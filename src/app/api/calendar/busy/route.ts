import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getBusyTimes } from "@/lib/meetings-api";

/**
 * GET /api/calendar/busy?hostUid=...&brandId=...&timeMin=...&timeMax=...
 *
 * Public endpoint (no auth) — returns busy time intervals for a host's
 * mapped calendar so the public booking page can grey-out occupied slots.
 *
 * Now delegates to meetings service GET /busy endpoint.
 */
export async function GET(req: NextRequest) {
  await connection();
  try {
    const { searchParams } = new URL(req.url);
    const hostUid = searchParams.get("hostUid");
    const brandId = searchParams.get("brandId");
    const timeMin = searchParams.get("timeMin");
    const timeMax = searchParams.get("timeMax");

    if (!hostUid || !brandId || !timeMin || !timeMax) {
      return NextResponse.json(
        { error: "Missing hostUid, brandId, timeMin, or timeMax" },
        { status: 400 },
      );
    }

    const minDate = new Date(timeMin);
    const maxDate = new Date(timeMax);
    if (isNaN(minDate.getTime()) || isNaN(maxDate.getTime())) {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    const busy = await getBusyTimes(hostUid, brandId, timeMin, timeMax);

    return NextResponse.json(
      { busy },
      {
        headers: {
          "Cache-Control": "public, max-age=120, s-maxage=120",
        },
      },
    );
  } catch (err) {
    console.error("Calendar busy GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
