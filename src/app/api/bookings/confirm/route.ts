import { NextRequest, NextResponse } from "next/server";
import { getBooking, getPublicData, updateBooking } from "@/lib/meetings-api";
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
 * After a public booking is created, the client calls this endpoint to:
 *   1. Create a Google Calendar event with a Meet link on the host's calendar
 *   2. Send confirmation email to guest + notification to host via Gmail
 *   3. Update the booking doc with meetLink + googleEventId
 *
 * Body: { bookingId: string, cancelToken: string }
 */
export async function POST(req: NextRequest) {
  try {
    const { bookingId, cancelToken } = (await req.json()) as {
      bookingId?: string;
      cancelToken?: string;
    };
    if (!bookingId || !cancelToken) {
      return NextResponse.json({ error: "Missing bookingId or cancelToken" }, { status: 400 });
    }

    // 1. Read the booking via meetings API
    const booking = await getBooking(bookingId, cancelToken);

    // 2. Read the host profile + event types via meetings public API
    const publicData = await getPublicData({ uid: booking.hostUid });
    const host = publicData.profile;
    const hostUid = booking.hostUid;
    const bookingBrandId = booking.brandId || host.brandId || "";

    // 3. Find the event type from the public data
    const eventType = publicData.eventTypes.find(
      (et) => et.id === booking.eventTypeId,
    );
    const meetingName = eventType
      ? (((eventType.name || eventType.title) as string) || "Meeting")
          .replace(/^\d+[\s-]*(minute|min(ute)?s?)[\s-]*/i, "")
          .trim() || "Meeting"
      : "Meeting";
    const locationStr = (eventType?.location as string) || "google_meet";
    const duration = (eventType?.duration as number) || 30;

    const locationLabel =
      locationStr === "google_meet"
        ? "Video"
        : locationStr === "phone"
          ? "Phone"
          : locationStr === "in_person"
            ? "In Person"
            : (eventType?.customLocation as string) || "Video";

    const hostName = (host.displayName as string) || "Host";
    const hostFirstName = hostName.split(" ")[0];
    const hostTz = (host.timezone as string) || "America/Toronto";
    const guestTz = booking.guestTimezone || "America/Toronto";

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);

    // Cancel/update URL
    const manageUrl = `https://slotitnow.com/booking/${bookingId}?token=${cancelToken}`;

    let meetLink: string | null = null;
    let googleEventId: string | null = null;
    let crmMeetingId: string | null = null;
    let calendarCreated = false;
    let emailSent = false;
    let calendarBrandId: string | null = null;
    let calAccountKey: string | null = null;
    let calCalendarId: string | null = null;

    // ─── 4. GOOGLE CALENDAR ───────────────────────────────────────
    try {
      const calendarMappings = host.calendarMappings;
      const mapping = calendarMappings?.[bookingBrandId];

      if (mapping) {
        console.log(
          `[Calendar] Using explicit mapping for brand=${bookingBrandId}: integration=${mapping.integrationBrandId} account=${mapping.accountKey} calendar=${mapping.calendarId}`,
        );
        calendarBrandId = mapping.integrationBrandId;
        calAccountKey = mapping.accountKey;
        calCalendarId = mapping.calendarId;
      } else {
        const calResult = await findConnectedCalendar(hostUid, bookingBrandId);

        if (calResult) {
          const { brandId: calBrand, status: calStatus } = calResult;
          calendarBrandId = calBrand;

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
            guestName: booking.guestName,
            guestEmail: booking.guestEmail,
            hostName,
            hostEmail: host.email as string,
            eventTypeName: (eventType?.name || eventType?.title) as string | undefined,
            calendar: {
              accountKey: calAccountKey,
              calendarId: calCalendarId,
              addMeet: locationStr === "google_meet",
              attendees: [booking.guestEmail],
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
      guestName: booking.guestName,
      guestEmail: booking.guestEmail,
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
      notes: booking.notes || undefined,
      bookingUrl: `slotitnow.com/${bookingBrandId || ""}`,
      manageUrl,
      custom: customTemplateSettings,
    };

    try {
      const gmailMappings = host.gmailMappings;
      const gmailMapping = gmailMappings?.[bookingBrandId];

      let gmailBrand: string | null = null;

      if (gmailMapping) {
        console.log(
          `[Gmail] Using explicit mapping for brand=${bookingBrandId}: integration=${gmailMapping.integrationBrandId}`,
        );
        gmailBrand = gmailMapping.integrationBrandId;
      } else {
        const gmailResult = await findConnectedGmail(hostUid, bookingBrandId);
        if (gmailResult) {
          gmailBrand = gmailResult.brandId;
        }
      }

      if (gmailBrand) {
        console.log(`[Gmail] Sending emails via brand=${gmailBrand}`);

        const guestEmail = isNowMode
          ? nowModeGuestEmail(emailData)
          : guestConfirmationEmail(emailData);

        await sendGmail(hostUid, {
          brandId: gmailBrand,
          to: booking.guestEmail,
          subject: guestEmail.subject,
          html: guestEmail.html,
          replyTo: host.email as string,
        });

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

    // ─── 6. UPDATE BOOKING via meetings API ───────────────────────
    const updateData: Record<string, unknown> = {
      bookingId,
      cancelToken,
    };
    if (googleEventId) updateData.googleEventId = googleEventId;
    if (meetLink) updateData.meetLink = meetLink;
    if (calendarCreated) {
      updateData.calendarSynced = true;
      updateData.calendarSyncedAt = new Date().toISOString();
      if (calendarBrandId) updateData.calendarBrandId = calendarBrandId;
      if (calAccountKey) updateData.calendarAccountKey = calAccountKey;
      if (calCalendarId) updateData.calendarId = calCalendarId;
      if (crmMeetingId) updateData.crmMeetingId = crmMeetingId;
    }
    if (emailSent) {
      updateData.emailSent = true;
      updateData.emailSentAt = new Date().toISOString();
    }

    // Only call update if we have something beyond bookingId+cancelToken
    if (Object.keys(updateData).length > 2) {
      await updateBooking(updateData);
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
