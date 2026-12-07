import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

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

/** GET /api/meetings/profile — fetch current user profile */
export async function GET(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const snap = await adminDb.doc(`users/${uid}`).get();
  if (!snap.exists) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  return NextResponse.json({ ...snap.data(), uid: snap.id });
}

/** POST /api/meetings/profile — create user profile */
export async function POST(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  await adminDb.doc(`users/${uid}`).set(body);
  return NextResponse.json({ success: true, uid });
}

/** PUT /api/meetings/profile — update user profile */
export async function PUT(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  await adminDb.doc(`users/${uid}`).update(body);
  return NextResponse.json({ success: true });
}
