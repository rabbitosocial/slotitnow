import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

async function verifyToken(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
}

/** GET /api/meetings/bookings — list bookings or fetch single by bookingId+cancelToken */
export async function GET(req: NextRequest) {
  const bookingId = req.nextUrl.searchParams.get("bookingId");
  const cancelToken = req.nextUrl.searchParams.get("cancelToken");

  // Public: fetch single booking by ID + cancel token (for manage page)
  if (bookingId) {
    const snap = await adminDb.doc(`bookings/${bookingId}`).get();
    if (!snap.exists) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const data = snap.data()!;

    // Verify cancel token
    if (!cancelToken || data.cancelToken !== cancelToken) {
      return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 });
    }

    // Fetch host name
    let hostName = "Host";
    if (data.hostUid) {
      const hostSnap = await adminDb.doc(`users/${data.hostUid}`).get();
      if (hostSnap.exists) hostName = hostSnap.data()?.displayName || "Host";
    }

    // Fetch event type name
    let eventTypeName = "";
    if (data.eventTypeId && data.hostUid) {
      const etSnap = await adminDb.doc(`users/${data.hostUid}/eventTypes/${data.eventTypeId}`).get();
      if (etSnap.exists) eventTypeName = etSnap.data()?.name || etSnap.data()?.title || "Meeting";
    }

    return NextResponse.json({
      booking: {
        id: snap.id,
        ...data,
        startTime: data.startTime?.toDate?.()?.toISOString() || data.startTime,
        endTime: data.endTime?.toDate?.()?.toISOString() || data.endTime,
        createdAt: data.createdAt?.toDate?.()?.toISOString() || data.createdAt,
        hostName,
        eventTypeName,
      },
    });
  }

  // Authenticated: list bookings for current user
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const status = req.nextUrl.searchParams.get("status");

  let query = adminDb.collection("bookings").where("hostUid", "==", uid);

  if (from) query = query.where("startTime", ">=", new Date(from));
  if (to) query = query.where("startTime", "<=", new Date(to));
  if (status) query = query.where("status", "==", status);

  query = query.orderBy("startTime", "asc");

  const snap = await query.get();
  const items = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      startTime: data.startTime?.toDate?.()?.toISOString() || data.startTime,
      endTime: data.endTime?.toDate?.()?.toISOString() || data.endTime,
      createdAt: data.createdAt?.toDate?.()?.toISOString() || data.createdAt,
    };
  });
  return NextResponse.json({ bookings: items });
}

/** POST /api/meetings/bookings — create a booking (public, no auth required) */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { id, startTime, endTime, ...data } = body;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await adminDb.doc(`bookings/${id}`).set({
    ...data,
    id,
    startTime: startTime ? Timestamp.fromDate(new Date(startTime)) : null,
    endTime: endTime ? Timestamp.fromDate(new Date(endTime)) : null,
    createdAt: FieldValue.serverTimestamp(),
  });
  return NextResponse.json({ success: true, id });
}

/** PUT /api/meetings/bookings — update a booking (auth or cancelToken) */
export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { bookingId, cancelToken, ...data } = body;
  const id = bookingId || body.id;
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  // Allow update with cancelToken (guest cancellation) or auth token
  if (cancelToken) {
    const snap = await adminDb.doc(`bookings/${id}`).get();
    if (!snap.exists) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (snap.data()?.cancelToken !== cancelToken) {
      return NextResponse.json({ error: "Invalid token" }, { status: 403 });
    }
  } else {
    const uid = await verifyToken(req);
    if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Add cancelledAt if status is being set to cancelled
  const updateData = { ...data };
  if (data.status === "cancelled" && !data.cancelledAt) {
    updateData.cancelledAt = FieldValue.serverTimestamp();
  }

  await adminDb.doc(`bookings/${id}`).update(updateData);
  return NextResponse.json({ success: true });
}
