import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import {
  findConnectedCalendar,
  findConnectedGmail,
  createMeeting,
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
 * Integrations may live under ANY of the host's brands (not just the
 * booking's brandId). We search all brands to find connected Calendar & Gmail.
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
    const hostUid = booking.hostUid as string;
    const bookingBrandId = booking.brandId || host.brandId;

    // 3. Read the event type for meeting details
    const etRef = adminDb.collection("users").doc(hostUid).collection("eventTypes").doc(booking.eventTypeId);
    const etSnap = await etRef.get();
    const eventType = etSnap.exists ? etSnap.data()! : null;
    const meetingName = eventType
      ? (eventType.name || eventType.title || "Meeting")
          .replace(/^\d+[\s-]*(minute|min(ute)?s?)[\s-]*/i, "")
          .trim() || "Meeting"
      : "Meeting";
    const locationStr = eventType?.location || "google_meet";
    const duration = eventType?.duration || 30;

    const locationLabel =
      locationStr === "google_meet"
        ? "Video"
        : locationStr === "phone"
          ? "Phone"
          : locationStr === "in_person"
            ? "In Person"
            : (eventType?.customLocation as string) || "Video";

    const hostName = host.displayName || "Host";
    const hostFirstName = hostName.split(" ")[0];
    const hostTz = host.timezone || "America/Toronto";
    const guestTz = booking.guestTimezone || "America/Toronto";

    const startTime = booking.startTime.toDate() as Date;
    const endTime = booking.endTime.toDate() as Date;

    // Cancel/update URL using the booking's cancelToken
    const cancelToken = booking.cancelToken as string | undefined;
    const manageUrl = cancelToken
      ? `https://slotitnow.com/booking/${bookingId}?token=${cancelToken}`
      : undefined;

    let meetLink: string | null = null;
    let googleEventId: string | null = null;
    let crmMeetingId: string | null = null;
    let calendarCreated = false;
    let emailSent = false;
    let calendarBrandId: string | null = null;
    let calAccountKey: string | null = null;
    let calCalendarId: string | null = null;

    // ─── 4. GOOGLE CALENDAR ───────────────────────────────────────
    // Check for an explicit brand → calendar mapping first, then fall back
    try {
      // Look up explicit brand → calendar mapping from user settings
      const calendarMappings = host.calendarMappings as
        | Record<string, { integrationBrandId: string; accountKey: string; calendarId: string }>
        | undefined;
      const mapping = calendarMappings?.[bookingBrandId];

      if (mapping) {
        // Use the explicit mapping
        console.log(
          `[Calendar] Using explicit mapping for brand=${bookingBrandId}: integration=${mapping.integrationBrandId} account=${mapping.accountKey} calendar=${mapping.calendarId}`,
        );
        calendarBrandId = mapping.integrationBrandId;
        calAccountKey = mapping.accountKey;
        calCalendarId = mapping.calendarId;
      } else {
        // Fall back to searching all brands for any connected calendar
        const calResult = await findConnectedCalendar(hostUid, bookingBrandId);

        if (calResult) {
          const { brandId: calBrand, status: calStatus } = calResult;
          calendarBrandId = calBrand;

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

          calAccountKey = targetAccount;
          calCalendarId = targetCalendar;
        } else {
          console.log("[Calendar] No connected calendar found across any brand");
        }
      }

      if (calAccountKey && calCalendarId && calendarBrandId) {
          const description = [
            `Booking with ${booking.guestName} (${booking.guestEmail})`,
            booking.notes ? `\nNote: ${booking.notes}` : "",
            `\nBooked via SlotIt`,
            manageUrl ? `\nManage: ${manageUrl}` : "",
          ].join("");

          console.log(
            `[Meeting] Creating via POST /v1/meetings brand=${calendarBrandId} account=${calAccountKey} calendar=${calCalendarId}`,
          );

          const result = await createMeeting(hostUid, {
            brandId: calendarBrandId,
            title: `Meet ${booking.guestName} x ${hostName}`,
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            timezone: hostTz,
            description,
            guestName: booking.guestName as string,
            guestEmail: booking.guestEmail as string,
            hostName,
            hostEmail: host.email as string,
            eventTypeName: eventType?.name || eventType?.title || undefined,
            calendar: {
              accountKey: calAccountKey,
              calendarId: calCalendarId,
              addMeet: locationStr === "google_meet",
              attendees: [booking.guestEmail as string],
              notifyAttendees: true,
            },
          });

          console.log("[Meeting] Result:", JSON.stringify(result));

          meetLink = result?.meetLink || null;
          googleEventId = result?.calendarEventId || null;
          crmMeetingId = (result?.meeting as Record<string, unknown>)?.meetingId as string || null;
          calendarCreated = true;
      }
    } catch (err) {
      console.error("Calendar integration error:", err);
    }

    // ─── 5. EMAIL NOTIFICATIONS ───────────────────────────────────
    const tzCity = guestTz.split("/").pop()?.replace(/_/g, " ") || guestTz;
    const isNowMode = booking.isNowMode === true;

    // Load custom email template settings (if any)
    const emailTemplates = (host.emailTemplates as Record<string, unknown>) || {};
    const customTemplateSettings = Object.keys(emailTemplates).length > 0
      ? {
          confirmationSubject: emailTemplates.confirmationSubject as string | undefined,
          hostNotificationSubject: emailTemplates.hostNotificationSubject as string | undefined,
          greeting: emailTemplates.greeting as string | undefined,
          hostGreeting: emailTemplates.hostGreeting as string | undefined,
          accentColor: emailTemplates.accentColor as string | undefined,
          bgColor: emailTemplates.bgColor as string | undefined,
          footerText: emailTemplates.footerText as string | undefined,
          showRabbitoBranding: emailTemplates.showRabbitoBranding as boolean | undefined,
        }
      : undefined;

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
      bookingUrl: `slotitnow.com/${bookingBrandId || ""}`,
      manageUrl,
      custom: customTemplateSettings,
    };

    // Check for explicit brand → Gmail mapping first, then fall back
    try {
      const gmailMappings = host.gmailMappings as
        | Record<string, { integrationBrandId: string; accountKey?: string }>
        | undefined;
      const gmailMapping = gmailMappings?.[bookingBrandId];

      let gmailBrand: string | null = null;

      if (gmailMapping) {
        console.log(
          `[Gmail] Using explicit mapping for brand=${bookingBrandId}: integration=${gmailMapping.integrationBrandId}`,
        );
        gmailBrand = gmailMapping.integrationBrandId;
      } else {
        // Fall back to searching all brands for any connected Gmail
        const gmailResult = await findConnectedGmail(hostUid, bookingBrandId);
        if (gmailResult) {
          gmailBrand = gmailResult.brandId;
        }
      }

      if (gmailBrand) {
        console.log(`[Gmail] Sending emails via brand=${gmailBrand}`);

        // Send confirmation to guest
        const guestEmail = isNowMode
          ? nowModeGuestEmail(emailData)
          : guestConfirmationEmail(emailData);

        await sendGmail(hostUid, {
          brandId: gmailBrand,
          to: booking.guestEmail as string,
          subject: guestEmail.subject,
          html: guestEmail.html,
          replyTo: host.email as string,
        });

        // Send notification to host
        const hostEmail = hostNotificationEmail(emailData);
        await sendGmail(hostUid, {
          brandId: gmailBrand,
          to: host.email as string,
          subject: hostEmail.subject,
          html: hostEmail.html,
        });

        emailSent = true;
        console.log("[Gmail] Both emails sent successfully");
      } else {
        console.log("[Gmail] No connected Gmail found across any brand");
      }
    } catch (err) {
      console.error("Email integration error:", err);
    }

    // ─── 6. UPDATE BOOKING ────────────────────────────────────────
    const updateData: Record<string, unknown> = {};
    if (googleEventId) updateData.googleEventId = googleEventId;
    if (meetLink) updateData.meetLink = meetLink;
    if (calendarCreated) {
      updateData.calendarSynced = true;
      updateData.calendarSyncedAt = new Date();
      if (calendarBrandId) updateData.calendarBrandId = calendarBrandId;
      if (calAccountKey) updateData.calendarAccountKey = calAccountKey;
      if (calCalendarId) updateData.calendarId = calCalendarId;
      if (crmMeetingId) updateData.crmMeetingId = crmMeetingId;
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
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
