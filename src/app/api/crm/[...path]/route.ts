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
    console.log(`[CRM Proxy] ${req.method} ${url.toString()} (auth: ${auth ? 'yes' : 'no'})`);
    const res = await fetch(url.toString(), {
      method: req.method,
      headers,
      body,
    });

    const data = await res.text();
    console.log(`[CRM Proxy] Response: ${res.status} ${res.statusText}, ${data.length} bytes, content-type: ${res.headers.get('content-type')}`);
    if (data.length < 500) console.log(`[CRM Proxy] Body: ${data}`);
    else console.log(`[CRM Proxy] Body preview: ${data.substring(0, 200)}...`);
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
