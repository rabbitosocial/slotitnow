import { NextRequest, NextResponse } from "next/server";
import { getBooking, getPublicData, updateBooking } from "@/lib/meetings-api";
import { deleteCalendarEvent, deleteMeetingRecord, findConnectedGmail, sendGmail } from "@/lib/crm-server";

/**
 * POST /api/bookings/cancel
 *
 * Cancels a booking: removes the Google Calendar event and
 * sends a cancellation email to the host.
 *
 * Body: { bookingId: string; cancelToken: string }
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

    // Read booking via meetings API (also verifies cancelToken)
    let booking;
    try {
      booking = await getBooking(bookingId, cancelToken);
    } catch {
      return NextResponse.json({ error: "Booking not found or invalid token" }, { status: 404 });
    }

    const hostUid = booking.hostUid;

    // Delete meeting + Google Calendar event
    if (booking.crmMeetingId && booking.calendarBrandId) {
      try {
        await deleteMeetingRecord(hostUid, booking.crmMeetingId, booking.calendarBrandId);
        console.log("[Cancel] Meeting + calendar event deleted via meetings API");
      } catch (err) {
        console.error("[Cancel] Failed to delete meeting:", err);
      }
    } else if (booking.googleEventId && booking.calendarBrandId && booking.calendarAccountKey && booking.calendarId) {
      try {
        await deleteCalendarEvent(hostUid, {
          brandId: booking.calendarBrandId,
          accountKey: booking.calendarAccountKey,
          calendarId: booking.calendarId,
          eventId: booking.googleEventId,
        });
        console.log("[Cancel] Calendar event deleted (legacy path)");
      } catch (err) {
        console.error("[Cancel] Failed to delete calendar event:", err);
      }
    }

    // Send cancellation email to host
    try {
      const publicData = await getPublicData({ uid: hostUid });
      const host = publicData.profile;
      const bookingBrandId = (booking.brandId || host.brandId) as string;

      const gmailMappings = host.gmailMappings;
      const gmailMapping = gmailMappings?.[bookingBrandId];

      let gmailBrand: string | null = null;

      if (gmailMapping) {
        console.log(
          `[Cancel Gmail] Using explicit mapping for brand=${bookingBrandId}: integration=${gmailMapping.integrationBrandId}`,
        );
        gmailBrand = gmailMapping.integrationBrandId;
      } else {
        const gmailResult = await findConnectedGmail(hostUid, bookingBrandId);
        if (gmailResult) {
          gmailBrand = gmailResult.brandId;
        }
      }

      if (gmailBrand) {
        const startTime = new Date(booking.startTime);
        const { format } = await import("date-fns");

        await sendGmail(hostUid, {
          brandId: gmailBrand,
          to: host.email as string,
          subject: `Cancelled: ${booking.guestName} — ${format(startTime, "EEEE, MMMM d")}`,
          html: `<div style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 16px;">
            <div style="background:#fff;border:1.5px solid #EBDDC0;border-radius:20px;padding:32px;text-align:center;">
              <div style="width:48px;height:48px;border-radius:50%;background:#FEF2F2;display:inline-flex;align-items:center;justify-content:center;margin-bottom:16px;">
                <span style="font-size:24px;">✕</span>
              </div>
              <h1 style="color:#1B1B1B;font-size:22px;font-weight:800;margin:0 0 16px;">Booking cancelled</h1>
              <p style="color:#4A3F35;font-size:15px;line-height:1.6;">
                <strong>${booking.guestName}</strong> cancelled their ${format(startTime, "h:mm a").toLowerCase()} meeting on ${format(startTime, "EEEE, MMMM d, yyyy")}.
              </p>
              <p style="color:#6B5A4A;font-size:12px;margin-top:24px;">
                Scheduled with <a href="https://slotitnow.com" style="color:#1B1B1B;font-weight:600;text-decoration:none;">Slot<span style="color:#B47A26;">It</span></a>
              </p>
              <p style="color:#9A8C7A;font-size:11px;margin:6px 0 0;">
                Bringing creative power to everyone. <a href="https://rabbito.social" style="color:#6B5A4A;font-weight:600;text-decoration:none;">Rabbito</a>
              </p>
            </div>
          </div>`,
          replyTo: booking.guestEmail,
        });
        console.log("[Cancel] Host notification email sent");
      } else {
        console.log("[Cancel] No connected Gmail found for cancellation email");
      }
    } catch (err) {
      console.error("[Cancel] Failed to send cancellation email:", err);
    }

    // Update booking status via meetings API
    await updateBooking({
      bookingId,
      cancelToken,
      status: "cancelled",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Booking cancel error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
