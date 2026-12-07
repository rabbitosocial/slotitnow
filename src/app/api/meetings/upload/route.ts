import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase-admin";
import { getStorage } from "firebase-admin/storage";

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

/** POST /api/meetings/upload — upload avatar */
export async function POST(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get("file") as File;
  if (!file) return NextResponse.json({ error: "file required" }, { status: 400 });

  const ext = file.name.split(".").pop() || "png";
  const bucket = getStorage().bucket("rabbito.firebasestorage.app");
  const filePath = `avatars/${uid}.${ext}`;
  const fileRef = bucket.file(filePath);

  const buffer = Buffer.from(await file.arrayBuffer());
  await fileRef.save(buffer, {
    contentType: file.type,
    metadata: { cacheControl: "public, max-age=31536000" },
  });

  await fileRef.makePublic();
  const downloadURL = `https://storage.googleapis.com/${bucket.name}/${filePath}`;

  return NextResponse.json({ success: true, url: downloadURL });
}

/** DELETE /api/meetings/upload — delete avatar */
export async function DELETE(req: NextRequest) {
  const uid = await verifyToken(req);
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { path } = await req.json();
  if (!path) return NextResponse.json({ error: "path required" }, { status: 400 });

  const bucket = getStorage().bucket("rabbito.firebasestorage.app");
  try {
    await bucket.file(path).delete();
  } catch {
    // ignore if file doesn't exist
  }
  return NextResponse.json({ success: true });
}
