import { NextRequest, NextResponse } from "next/server";

const BRAND_API = "https://brand-687531867017.northamerica-northeast1.run.app";

/**
 * Proxy brand API requests server-side to avoid CORS issues.
 * GET  /api/brand?brandId=xxx → BRAND_API?brandId=xxx
 * POST /api/brand             → BRAND_API (with JSON body)
 */
async function handler(req: NextRequest) {
  const url = new URL(BRAND_API);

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

    return new NextResponse(data, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("content-type") || "application/json",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: { code: "PROXY_ERROR", message: "Failed to reach Brand API" } },
      { status: 502 },
    );
  }
}

export const GET = handler;
export const POST = handler;
