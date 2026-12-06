import { NextRequest, NextResponse } from "next/server";

const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

/**
 * Proxy all CRM API requests server-side to avoid CORS issues.
 * Client calls /api/crm/v1/meetings?brandId=media → proxied to CRM_BASE/v1/meetings?brandId=media
 */
async function handler(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const crmPath = "/" + path.join("/");
  // CRM_BASE includes /crm-v2 path — append, don't use as base (new URL with
  // an absolute path strips the base path segment).
  const url = new URL(CRM_BASE + crmPath);

  // Forward query params
  req.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  // Forward auth header
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const auth = req.headers.get("authorization");
  if (auth) headers["Authorization"] = auth;

  // Forward body for non-GET
  let body: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    try {
      body = await req.text();
    } catch {
      // no body
    }
  }

  try {
    const res = await fetch(url.toString(), {
      method: req.method,
      headers,
      body,
    });

    const data = await res.text();

    // DEBUG: log CRM response shape for meetings endpoint
    if (crmPath.includes('/meetings')) {
      try {
        const parsed = JSON.parse(data);
        const dataArr = parsed.data;
        console.log(`[CRM Proxy] ${crmPath} status=${res.status} responseKeys=${Object.keys(parsed).join(',')} dataIsArray=${Array.isArray(dataArr)} dataLen=${dataArr?.length ?? 'N/A'}`);
        if (Array.isArray(dataArr) && dataArr.length > 0) {
          const sample = dataArr[0];
          console.log(`[CRM Proxy] sample meeting: ${JSON.stringify({ meetingId: sample.meetingId, title: sample.title, startTime: sample.startTime, startTimeType: typeof sample.startTime, endTime: sample.endTime, endTimeType: typeof sample.endTime }).substring(0, 500)}`);
        }
      } catch (parseErr) {
        console.log(`[CRM Proxy] ${crmPath} non-JSON response (${data.length} bytes): ${data.substring(0, 200)}`);
      }
    }

    return new NextResponse(data, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("content-type") || "application/json",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: { code: "PROXY_ERROR", message: "Failed to reach CRM API" } },
      { status: 502 },
    );
  }
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
