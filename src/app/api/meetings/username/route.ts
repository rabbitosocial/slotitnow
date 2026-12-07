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

/** GET /api/meetings/username?slug=xxx — check if username is available */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug");
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });

  const snap = await adminDb.doc(`usernames/${slug}`).get();
  return NextResponse.json({ available: !snap.exists });
}

/** POST /api/meetings/username — reserve a username */
export async function POST(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { slug } = body;
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });

  // Check if already taken
  const existing = await adminDb.doc(`usernames/${slug}`).get();
  if (existing.exists) return NextResponse.json({ error: "Username taken" }, { status: 409 });

  await adminDb.doc(`usernames/${slug}`).set({ uid });
  return NextResponse.json({ success: true });
}
