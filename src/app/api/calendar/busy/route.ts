import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

/**
 * GET /api/calendar/busy?hostUid=...&brandId=...&timeMin=...&timeMax=...
 *
 * Public endpoint (no auth) — returns busy time intervals for a host's
 * mapped calendar so the public booking page can grey-out occupied slots.
 *
 * Flow:
 *   1. Read host's calendarMappings to find which CRM brand/calendar is
 *      mapped for the requested brandId.
 *   2. Query crm/{integrationBrandId}/meetings for events on that calendar
 *      within [timeMin, timeMax].
 *   3. Return only { start, end } pairs — no titles or guest details.
 *
 * Falls back to searching ALL meetings for the brand when no explicit
 * mapping exists (matches the booking confirm fallback behaviour).
 */
export async function GET(req: NextRequest) {
  await connection();
  try {
    const { searchParams } = new URL(req.url);
    const hostUid = searchParams.get("hostUid");
    const brandId = searchParams.get("brandId");
    const timeMin = searchParams.get("timeMin");
    const timeMax = searchParams.get("timeMax");

    if (!hostUid || !brandId || !timeMin || !timeMax) {
      return NextResponse.json(
        { error: "Missing hostUid, brandId, timeMin, or timeMax" },
        { status: 400 },
      );
    }

    const minDate = new Date(timeMin);
    const maxDate = new Date(timeMax);
    if (isNaN(minDate.getTime()) || isNaN(maxDate.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    // Read host profile for calendar mappings
    const hostSnap = await adminDb.collection("users").doc(hostUid).get();
    if (!hostSnap.exists) {
      return NextResponse.json({ error: "Host not found" }, { status: 404 });
    }
    const host = hostSnap.data()!;

    const calendarMappings = host.calendarMappings as
      | Record<string, { integrationBrandId: string; accountKey: string; calendarId: string }>
      | undefined;
    const mapping = calendarMappings?.[brandId];

    // Determine which CRM brand's meetings to query
    let integrationBrandId: string;
    let filterCalendarId: string | null = null;

    if (mapping) {
      integrationBrandId = mapping.integrationBrandId;
      filterCalendarId = mapping.calendarId;
    } else {
      // No explicit mapping — use the brandId itself as the CRM brand
      integrationBrandId = brandId;
    }

    // Query meetings store: crm/{brandId}/meetings
    const { Timestamp } = await import("firebase-admin/firestore");
    let query = adminDb
      .collection("crm")
      .doc(integrationBrandId)
      .collection("meetings")
      .where("startTime", ">=", Timestamp.fromDate(minDate))
      .where("startTime", "<=", Timestamp.fromDate(maxDate));

    // When we have an explicit calendar mapping, filter to that calendar only
    if (filterCalendarId) {
      query = query.where("calendarId", "==", filterCalendarId);
    }

    const snap = await query.get();

    const busy: Array<{ start: string; end: string }> = [];
    for (const doc of snap.docs) {
      const data = doc.data();
      // Skip cancelled events
      if (data.status === "canceled" || data.status === "cancelled") continue;
      const start = data.startTime?.toDate?.();
      const end = data.endTime?.toDate?.();
      if (start && end) {
        busy.push({ start: start.toISOString(), end: end.toISOString() });
      }
    }

    return NextResponse.json(
      { busy },
      {
        headers: {
          // Cache for 2 minutes — balance between freshness and load
          "Cache-Control": "public, max-age=120, s-maxage=120",
        },
      },
    );
  } catch (err) {
    console.error("Calendar busy GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
