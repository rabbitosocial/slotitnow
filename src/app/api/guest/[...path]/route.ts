import { NextRequest, NextResponse } from "next/server";

const GUEST_API = "https://guest-awlhauklia-uc.a.run.app";

/**
 * Proxy guest API requests server-side to avoid CORS issues.
 * GET /api/guest/user/blogs → GUEST_API/user/blogs
 */
async function handler(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const guestPath = "/" + path.join("/");
  const url = new URL(GUEST_API + guestPath);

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

  try {
    const res = await fetch(url.toString(), {
      method: req.method,
      headers,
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
      { error: { code: "PROXY_ERROR", message: "Failed to reach Guest API" } },
      { status: 502 },
    );
  }
}

export const GET = handler;
