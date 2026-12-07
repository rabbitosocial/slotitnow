import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

/** GET /api/meetings/public?slug=xxx — public user lookup by username/brand */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug");
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });

  // Try username first
  let snap = await adminDb.collection("users").where("username", "==", slug).get();
  let matchedBrand: string | null = null;

  // Try brands array
  if (snap.empty) {
    snap = await adminDb.collection("users").where("brands", "array-contains", slug).get();
    if (!snap.empty) matchedBrand = slug;
  }

  // Try brandId
  if (snap.empty) {
    snap = await adminDb.collection("users").where("brandId", "==", slug).get();
    if (!snap.empty) matchedBrand = slug;
  }

  if (snap.empty) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const userDoc = snap.docs[0];
  const profile = { ...userDoc.data(), uid: userDoc.id };

  // Get event types
  const etSnap = await adminDb.collection(`users/${userDoc.id}/eventTypes`).get();
  const eventTypes = etSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Get availability
  const avSnap = await adminDb.collection(`users/${userDoc.id}/availability`).get();
  const availability = avSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Get bookings
  const bkSnap = await adminDb.collection("bookings").where("hostUid", "==", userDoc.id).get();
  const bookings = bkSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      startTime: data.startTime?.toDate?.()?.toISOString() || data.startTime,
      endTime: data.endTime?.toDate?.()?.toISOString() || data.endTime,
    };
  });

  return NextResponse.json({ profile, eventTypes, availability, bookings, matchedBrand });
}
