import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/**
 * Email template customization API.
 *
 * Stored in Firestore: users/{uid}.emailTemplates
 *
 * Shape:
 *   {
 *     confirmationSubject?: string;   // e.g. "Confirmed: {{meetingName}} with {{hostName}} — {{date}}"
 *     hostNotificationSubject?: string;
 *     greeting?: string;              // e.g. "You're booked" / "Meeting confirmed"
 *     hostGreeting?: string;          // e.g. "New booking"
 *     accentColor?: string;           // hex e.g. "#B47A26"
 *     bgColor?: string;              // hex e.g. "#FFF7E6"
 *     footerText?: string;           // custom footer line
 *     showRabbitoBranding?: boolean;  // default true
 *   }
 *
 * GET  /api/email-templates → returns current templates
 * PUT  /api/email-templates → saves template overrides
 */

async function verifyAuth(req: NextRequest): Promise<string> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Unauthorized");
  }
  const token = authHeader.slice(7);
  const decoded = await adminAuth.verifyIdToken(token);
  return decoded.uid;
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const uid = await verifyAuth(req);
    const userDoc = await adminDb.collection("users").doc(uid).get();
    const templates = userDoc.data()?.emailTemplates || {};
    return NextResponse.json({ templates });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Email templates GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  await connection();
  try {
    const uid = await verifyAuth(req);
    const body = (await req.json()) as Record<string, unknown>;

    // Validate — only allow known fields
    const allowed = [
      "confirmationSubject",
      "hostNotificationSubject",
      "greeting",
      "hostGreeting",
      "accentColor",
      "bgColor",
      "footerText",
      "showRabbitoBranding",
    ];

    const templates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) {
        templates[key] = body[key];
      }
    }

    const userRef = adminDb.collection("users").doc(uid);
    await userRef.set({ emailTemplates: templates }, { merge: true });

    // Return updated templates
    const userDoc = await userRef.get();
    const saved = userDoc.data()?.emailTemplates || {};
    return NextResponse.json({ templates: saved });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Email templates PUT error:", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
