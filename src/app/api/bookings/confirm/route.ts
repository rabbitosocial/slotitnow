import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import {
  getCalendarStatus,
  createCalendarEvent,
  getGmailStatus,
  sendGmail,
} from "@/lib/crm-server";
import {
  guestConfirmationEmail,
  hostNotificationEmail,
  nowModeGuestEmail,
} from "@/lib/email-templates";
import { format } from "date-fns";

/**
 * POST /api/bookings/confirm
 *
 * After a public booking is created in Firestore, the client calls this
 * endpoint to:
 *   1. Create a Google Calendar event with a Meet link on the host's calendar
 *   2. Send confirmation email to guest + notification to host via Gmail
 *   3. Update the booking doc with meetLink + googleEventId
 *
 * This runs server-side so we can use the CRM API (which needs the host's
 * stored OAuth tokens) without exposing them to the guest.
 *
 * Body: { bookingId: string }
 */
export async function POST(req: NextRequest) {
  try {
    const { bookingId } = (await req.json()) as { bookingId?: string };
    if (!bookingId) {
      return NextResponse.json({ error: "Missing bookingId" }, { status: 400 });
    }

    // 1. Read the booking
    const bookingRef = adminDb.collection("bookings").doc(bookingId);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }
    const booking = bookingSnap.data()!;

    // 2. Read the host profile
    const hostRef = adminDb.collection("users").doc(booking.hostUid);
    const hostSnap = await hostRef.get();
    if (!hostSnap.exists) {
      return NextResponse.json({ error: "Host not found" }, { status: 404 });
    }
    const host = hostSnap.data()!;
    const brandId = booking.brandId || host.brandId;
    const hostUid = booking.hostUid as string;

    if (!brandId) {
      return NextResponse.json(
        { ok: true, calendarCreated: false, emailSent: false, reason: "No brandId — integrations not available" },
        { status: 200 },
      );
    }

    // 3. Read the event type for meeting details
    const etRef = adminDb.collection("users").doc(hostUid).collection("eventTypes").doc(booking.eventTypeId);
    const etSnap = await etRef.get();
    const eventType = etSnap.exists ? etSnap.data()! : null;
    const meetingName = eventType
      ? (eventType.name || eventType.title || "Meeting").replace(/^\d+[\s-]*(minute|min(ute)?s?)[\s-]*/i, "").trim() || "Meeting"
      : "Meeting";
    const locationStr = eventType?.location || "google_meet";
    const duration = eventType?.duration || 30;

    const locationLabel = locationStr === "google_meet" ? "Video"
      : locationStr === "phone" ? "Phone"
      : locationStr === "in_person" ? "In Person"
      : (eventType?.customLocation as string) || "Video";

    const hostName = host.displayName || "Host";
    const hostFirstName = hostName.split(" ")[0];
    const hostTz = host.timezone || "America/Toronto";
    const guestTz = booking.guestTimezone || "America/Toronto";

    const startTime = booking.startTime.toDate() as Date;
    const endTime = booking.endTime.toDate() as Date;

    let meetLink: string | null = null;
    let googleEventId: string | null = null;
    let calendarCreated = false;
    let emailSent = false;

    // ─── 4. GOOGLE CALENDAR ───────────────────────────────────────
    try {
      const calStatus = await getCalendarStatus(hostUid, brandId);

      if (calStatus.accounts && calStatus.accounts.length > 0) {
        // Find a writable primary calendar
        let targetAccount: string | null = null;
        let targetCalendar: string | null = null;

        for (const acc of calStatus.accounts) {
          for (const cal of acc.calendars) {
            if (cal.enabled && (cal.accessRole === "owner" || cal.accessRole === "writer")) {
              if (cal.primary || !targetCalendar) {
                targetAccount = acc.accountKey;
                targetCalendar = cal.id;
                if (cal.primary) break;
              }
            }
          }
          if (targetCalendar) break;
        }

        if (targetAccount && targetCalendar) {
          const description = [
            `Booking with ${booking.guestName} (${booking.guestEmail})`,
            booking.notes ? `\nNote: ${booking.notes}` : "",
            `\nBooked via SlotIt`,
          ].join("");

          const eventResult = await createCalendarEvent(hostUid, {
            brandId,
            accountKey: targetAccount,
            calendarId: targetCalendar,
            title: `${meetingName} — ${booking.guestName}`,
            description,
            start: startTime.toISOString(),
            end: endTime.toISOString(),
            timezone: hostTz,
            attendees: [booking.guestEmail],
            addMeet: locationStr === "google_meet",
            notifyAttendees: true,
          });

          meetLink = eventResult?.meeting?.meetLink
            || eventResult?.meeting?.conferenceUrl
            || eventResult?.meeting?.hangoutLink
            || null;
          googleEventId = eventResult?.eventId || null;
          calendarCreated = true;
        }
      }
    } catch (err) {
      console.error("Calendar integration error:", err);
      // Continue — calendar is optional
    }

    // ─── 5. EMAIL NOTIFICATIONS ───────────────────────────────────
    const tzCity = guestTz.split("/").pop()?.replace(/_/g, " ") || guestTz;
    const isNowMode = booking.isNowMode === true;

    const emailData = {
      guestName: booking.guestName as string,
      guestEmail: booking.guestEmail as string,
      hostName,
      hostFirstName,
      meetingName,
      date: format(startTime, "EEEE, MMMM d, yyyy"),
      time: format(startTime, "h:mm a").toLowerCase(),
      duration,
      timezone: guestTz,
      tzCity,
      meetLink: meetLink || undefined,
      location: locationLabel,
      notes: (booking.notes as string) || undefined,
      bookingUrl: `slotitnow.com/${brandId}`,
    };

    try {
      const gmailStatus = await getGmailStatus(hostUid, brandId);

      if (gmailStatus.connected) {
        // Send confirmation to guest
        const guestEmail = isNowMode
          ? nowModeGuestEmail(emailData)
          : guestConfirmationEmail(emailData);

        await sendGmail(hostUid, {
          brandId,
          to: booking.guestEmail as string,
          subject: guestEmail.subject,
          html: guestEmail.html,
          replyTo: host.email as string,
        });

        // Send notification to host
        const hostEmail = hostNotificationEmail(emailData);
        await sendGmail(hostUid, {
          brandId,
          to: host.email as string,
          subject: hostEmail.subject,
          html: hostEmail.html,
        });

        emailSent = true;
      }
    } catch (err) {
      console.error("Email integration error:", err);
      // Continue — email is optional
    }

    // ─── 6. UPDATE BOOKING ────────────────────────────────────────
    const updateData: Record<string, unknown> = {};
    if (googleEventId) updateData.googleEventId = googleEventId;
    if (meetLink) updateData.meetLink = meetLink;
    if (calendarCreated) {
      updateData.calendarSynced = true;
      updateData.calendarSyncedAt = new Date();
    }
    if (emailSent) {
      updateData.emailSent = true;
      updateData.emailSentAt = new Date();
    }

    if (Object.keys(updateData).length > 0) {
      await bookingRef.update(updateData);
    }

    return NextResponse.json({
      ok: true,
      calendarCreated,
      emailSent,
      meetLink: meetLink || undefined,
      googleEventId: googleEventId || undefined,
    });
  } catch (err) {
    console.error("Booking confirm error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
