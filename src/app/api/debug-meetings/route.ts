import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

/**
 * DEBUG ONLY — temporary diagnostic endpoint.
 * Tests both direct Firestore read and CRM proxy pipeline.
 * DELETE THIS FILE once calendar is confirmed working.
 */
export async function GET(req: NextRequest) {
  const results: Record<string, unknown> = {};

  // 1) Direct Firestore read — do meetings exist?
  try {
    const snap = await adminDb
      .collection("crm")
      .doc("media")
      .collection("meetings")
      .orderBy("startTime", "desc")
      .limit(3)
      .get();

    results.firestore = {
      count: snap.size,
      meetings: snap.docs.map((doc) => {
        const d = doc.data();
        const startTime = d.startTime;
        return {
          id: doc.id,
          title: d.title,
          status: d.status,
          startTime_raw: JSON.stringify(startTime),
          startTime_type: startTime?.constructor?.name,
          startTime_iso: startTime?.toDate?.()?.toISOString?.() ?? "N/A",
        };
      }),
    };
  } catch (err) {
    results.firestore = { error: String(err) };
  }

  // 2) Test CRM API proxy (without auth — will get 401, but tests connectivity)
  try {
    const proxyUrl = `${req.nextUrl.origin}/api/crm/v1/meetings?brandId=media&limit=1`;
    const proxyRes = await fetch(proxyUrl);
    results.proxy_no_auth = {
      status: proxyRes.status,
      contentType: proxyRes.headers.get("content-type"),
      bodyPreview: (await proxyRes.text()).substring(0, 200),
    };
  } catch (err) {
    results.proxy_no_auth = { error: String(err) };
  }

  // 3) Test CRM API direct (without auth — will get 401, but tests connectivity)
  try {
    const directRes = await fetch(
      "https://us-central1-rabbito.cloudfunctions.net/crm-v2/v1/meetings?brandId=media&limit=1"
    );
    results.direct_no_auth = {
      status: directRes.status,
      contentType: directRes.headers.get("content-type"),
      bodyPreview: (await directRes.text()).substring(0, 200),
    };
  } catch (err) {
    results.direct_no_auth = { error: String(err) };
  }

  // 4) Forward the auth header from the request to test authenticated proxy
  const authHeader = req.headers.get("authorization");
  if (authHeader) {
    try {
      const proxyUrl = `${req.nextUrl.origin}/api/crm/v1/meetings?brandId=media&from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z&limit=5`;
      const proxyRes = await fetch(proxyUrl, {
        headers: { Authorization: authHeader },
      });
      const body = await proxyRes.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(body);
      } catch {
        parsed = { raw: body.substring(0, 500) };
      }
      results.proxy_with_auth = {
        status: proxyRes.status,
        contentType: proxyRes.headers.get("content-type"),
        bodyLength: body.length,
        dataIsArray: Array.isArray((parsed as { data?: unknown }).data),
        dataLength: Array.isArray((parsed as { data?: unknown[] }).data)
          ? (parsed as { data: unknown[] }).data.length
          : "N/A",
        firstMeeting:
          Array.isArray((parsed as { data?: Record<string, unknown>[] }).data) &&
          (parsed as { data: Record<string, unknown>[] }).data[0]
            ? {
                meetingId: (parsed as { data: Record<string, unknown>[] }).data[0].meetingId,
                title: String(
                  (parsed as { data: Record<string, unknown>[] }).data[0].title ?? ""
                ).substring(0, 30),
                startTime: (parsed as { data: Record<string, unknown>[] }).data[0].startTime,
                startTimeType: typeof (parsed as { data: Record<string, unknown>[] }).data[0]
                  .startTime,
              }
            : "none",
      };
    } catch (err) {
      results.proxy_with_auth = { error: String(err) };
    }
  } else {
    results.proxy_with_auth = "No auth header provided";
  }

  return NextResponse.json(results, { status: 200 });
}
