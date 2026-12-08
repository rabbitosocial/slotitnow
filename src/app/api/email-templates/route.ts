import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getProfile, updateProfile } from "@/lib/meetings-api";

/**
 * Email template customization API.
 * Now accessed via meetings service GET/PUT /profile.
 *
 * GET  /api/email-templates → returns current templates
 * PUT  /api/email-templates → saves template overrides
 */

function getBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  return authHeader.slice(7);
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const token = getBearerToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await getProfile(token);
    const templates = profile.emailTemplates || {};
    return NextResponse.json({ templates });
  } catch (err) {
    if ((err as Error).message?.includes("401")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Email templates GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  await connection();
  try {
    const token = getBearerToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

    await updateProfile(token, { emailTemplates: templates });

    // Return updated templates
    const updated = await getProfile(token);
    const saved = updated.emailTemplates || {};
    return NextResponse.json({ templates: saved });
  } catch (err) {
    if ((err as Error).message?.includes("401")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Email templates PUT error:", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
