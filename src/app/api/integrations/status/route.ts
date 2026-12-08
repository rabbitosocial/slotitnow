import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getProfile } from "@/lib/meetings-api";
import {
  getCalendarStatus,
  getGmailStatus,
} from "@/lib/crm-server";

/**
 * GET /api/integrations/status?brandId=xxx
 *
 * Returns the connection status of Google Calendar and Gmail for the
 * authenticated user's brand. Uses meetings service for auth verification.
 */
export async function GET(req: NextRequest) {
  await connection();
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.slice(7);

    // Verify token + get uid via meetings service
    let uid: string;
    try {
      const profile = await getProfile(token);
      uid = profile.uid;
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const brandId = req.nextUrl.searchParams.get("brandId");
    if (!brandId) {
      return NextResponse.json({ error: "Missing brandId" }, { status: 400 });
    }

    // Fetch both statuses in parallel
    const [calResult, gmailResult] = await Promise.allSettled([
      getCalendarStatus(uid, brandId),
      getGmailStatus(uid, brandId),
    ]);

    const calendar = calResult.status === "fulfilled"
      ? {
          connected: (calResult.value.accounts?.length ?? 0) > 0,
          accounts: calResult.value.accounts || [],
        }
      : { connected: false, accounts: [], error: (calResult.reason as Error)?.message };

    const gmail = gmailResult.status === "fulfilled"
      ? {
          connected: gmailResult.value.connected,
          email: gmailResult.value.email,
        }
      : { connected: false, error: (gmailResult.reason as Error)?.message };

    return NextResponse.json({ calendar, gmail });
  } catch (err) {
    console.error("Integration status error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
