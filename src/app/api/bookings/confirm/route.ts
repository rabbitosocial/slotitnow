import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

/**
 * POST /api/bookings/confirm
 *
 * After a public booking is created in Firestore, the client calls this
 * endpoint to:
 *   1. Create a Google Calendar event with a Meet link on the host's calendar
 *   2. Update the booking doc with meetLink + googleEventId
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

    if (!brandId) {
      return NextResponse.json(
        { ok: true, calendarCreated: false, reason: "No brandId — calendar integration not available" },
        { status: 200 },
      );
    }

    // 3. Read the event type for meeting details
    const etRef = adminDb.collection("users").doc(booking.hostUid).collection("eventTypes").doc(booking.eventTypeId);
    const etSnap = await etRef.get();
    const eventType = etSnap.exists ? etSnap.data()! : null;
    const meetingName = eventType
      ? (eventType.name || eventType.title || "Meeting")
      : "Meeting";
    const locationStr = eventType?.location || "google_meet";

    // 4. Check if host has Google Calendar connected via CRM
    let calStatus: { accounts: Array<{ accountKey: string; email: string; calendars: Array<{ id: string; enabled: boolean; accessRole?: string; primary?: boolean }> }> };
    try {
      const statusRes = await fetch(
        `${CRM_BASE}/v1/integrations/google-calendar/status?brandId=${encodeURIComponent(brandId)}`,
        { headers: { "Content-Type": "application/json" } },
      );
      if (!statusRes.ok) {
        return NextResponse.json(
          { ok: true, calendarCreated: false, reason: "Google Calendar not connected" },
          { status: 200 },
        );
      }
      calStatus = await statusRes.json();
    } catch {
      return NextResponse.json(
        { ok: true, calendarCreated: false, reason: "Could not check calendar status" },
        { status: 200 },
      );
    }

    if (!calStatus.accounts || calStatus.accounts.length === 0) {
      return NextResponse.json(
        { ok: true, calendarCreated: false, reason: "No Google Calendar accounts connected" },
        { status: 200 },
      );
    }

    // Pick the first account with a writable primary calendar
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

    if (!targetAccount || !targetCalendar) {
      return NextResponse.json(
        { ok: true, calendarCreated: false, reason: "No writable calendar found" },
        { status: 200 },
      );
    }

    // 5. Create the Google Calendar event with Meet link
    const startTime = booking.startTime.toDate();
    const endTime = booking.endTime.toDate();
    const guestTz = booking.guestTimezone || "America/Toronto";
    const hostTz = host.timezone || "America/Toronto";

    const description = [
      `Booking with ${booking.guestName} (${booking.guestEmail})`,
      booking.notes ? `\nNote: ${booking.notes}` : "",
      `\nBooked via SlotIt`,
    ].join("");

    const eventPayload = {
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
    };

    let eventResult: { eventId?: string; meeting?: { meetLink?: string; conferenceUrl?: string } & Record<string, unknown> };
    try {
      const eventRes = await fetch(
        `${CRM_BASE}/v1/integrations/google-calendar/events`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(eventPayload),
        },
      );

      if (!eventRes.ok) {
        const errBody = await eventRes.text();
        console.error("Calendar event creation failed:", eventRes.status, errBody);
        return NextResponse.json(
          { ok: true, calendarCreated: false, reason: `Calendar API error: ${eventRes.status}` },
          { status: 200 },
        );
      }

      eventResult = await eventRes.json();
    } catch (err) {
      console.error("Calendar event creation error:", err);
      return NextResponse.json(
        { ok: true, calendarCreated: false, reason: "Failed to create calendar event" },
        { status: 200 },
      );
    }

    // 6. Update the booking with meetLink and googleEventId
    const meetLink = eventResult?.meeting?.meetLink
      || eventResult?.meeting?.conferenceUrl
      || (eventResult?.meeting as Record<string, unknown>)?.hangoutLink as string
      || null;

    const updateData: Record<string, unknown> = {};
    if (eventResult?.eventId) updateData.googleEventId = eventResult.eventId;
    if (meetLink) updateData.meetLink = meetLink;
    updateData.calendarSynced = true;
    updateData.calendarSyncedAt = new Date();

    if (Object.keys(updateData).length > 0) {
      await bookingRef.update(updateData);
    }

    return NextResponse.json({
      ok: true,
      calendarCreated: true,
      meetLink: meetLink || undefined,
      googleEventId: eventResult?.eventId || undefined,
    });
  } catch (err) {
    console.error("Booking confirm error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
