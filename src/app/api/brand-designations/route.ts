import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/** GET — returns the user's brand designations map */
export async function GET(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await adminDb.collection("users").doc(decoded.uid).get();
    const data = snap.data();

    return NextResponse.json({
      designations: data?.brandDesignations || {},
    });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

/** PUT — saves the user's brand designations map */
export async function PUT(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const decoded = await adminAuth.verifyIdToken(token);
    const body = (await req.json()) as { designations?: Record<string, string> };
    const designations = body.designations || {};

    // Validate — only string values, max 100 chars each
    for (const [key, val] of Object.entries(designations)) {
      if (typeof val !== "string" || val.length > 100) {
        return NextResponse.json(
          { error: `Invalid designation for ${key}` },
          { status: 400 },
        );
      }
    }

    await adminDb.collection("users").doc(decoded.uid).update({
      brandDesignations: designations,
    });

    return NextResponse.json({ designations });
  } catch {
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
}
