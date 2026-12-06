import { NextResponse } from "next/server";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

// Initialize admin SDK if not already
if (!getApps().length) {
  initializeApp({ projectId: "rabbito" });
}
const adminDb = getFirestore();

function toIso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  const maybe = value as { toDate?: () => Date };
  if (typeof maybe.toDate === "function") return maybe.toDate().toISOString();
  return undefined;
}

export async function GET() {
  const from = new Date(2026, 10, 1); // Nov 1
  const to = new Date(2026, 13, 0); // Jan 31

  // 1. Fetch raw meetings from Firestore (same as CRM API)
  const snap = await adminDb
    .collection("crm")
    .doc("media")
    .collection("meetings")
    .where("startTime", ">=", Timestamp.fromDate(from))
    .where("startTime", "<=", Timestamp.fromDate(to))
    .orderBy("startTime", "asc")
    .limit(20)
    .get();

  // 2. Simulate CRM API's toResponse (converts Timestamps to ISO strings)
  const apiResponse = snap.docs.map((doc) => {
    const d = doc.data();
    return {
      meetingId: doc.id,
      title: d.title ?? "",
      startTime: toIso(d.startTime) ?? "",
      endTime: toIso(d.endTime),
      status: d.status,
      calendarColor: d.calendarColor,
      guestName: d.guestName,
      guestEmail: d.guestEmail,
    };
  });

  // 3. Simulate client-side parsing (from calendar page.tsx)
  const clientEvents = [];
  const skipped = [];
  for (const m of apiResponse) {
    const rawStart = m.startTime;
    const rawEnd = m.endTime;

    const startDate =
      typeof rawStart === "string"
        ? new Date(rawStart)
        : rawStart &&
            typeof rawStart === "object" &&
            "_seconds" in (rawStart as Record<string, unknown>)
          ? new Date(
              (rawStart as unknown as { _seconds: number })._seconds * 1000,
            )
          : new Date(rawStart as string);

    const endDate = rawEnd
      ? typeof rawEnd === "string"
        ? new Date(rawEnd)
        : rawEnd &&
            typeof rawEnd === "object" &&
            "_seconds" in (rawEnd as Record<string, unknown>)
          ? new Date(
              (rawEnd as unknown as { _seconds: number })._seconds * 1000,
            )
          : new Date(rawEnd as string)
      : new Date(startDate.getTime() + 30 * 60000);

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      skipped.push({
        meetingId: m.meetingId,
        rawStart,
        rawEnd,
        startValid: !isNaN(startDate.getTime()),
        endValid: !isNaN(endDate.getTime()),
      });
      continue;
    }

    clientEvents.push({
      id: m.meetingId,
      title: m.title || m.guestName || "Meeting",
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      status: m.status === "canceled" ? "cancelled" : "confirmed",
      calendarColor: m.calendarColor,
    });
  }

  return NextResponse.json({
    rawMeetingsCount: snap.size,
    apiResponseSample: apiResponse.slice(0, 3),
    clientEventsCount: clientEvents.length,
    clientEventsSample: clientEvents.slice(0, 3),
    skippedCount: skipped.length,
    skippedSample: skipped.slice(0, 5),
  });
}
