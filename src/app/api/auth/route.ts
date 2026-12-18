import { NextRequest, NextResponse } from "next/server";

const AUTH_API = "https://us-central1-rabbito.cloudfunctions.net/auth";
const TENANT_ID = "slotit-ee6kr";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const path = req.nextUrl.searchParams.get("path") || "";
  const url = path ? `${AUTH_API}/${path}` : AUTH_API;

  // Inject tenantId for login (root path) and password reset
  const enrichedBody = { ...body };
  if (!path) {
    // Login request
    enrichedBody.tenantId = TENANT_ID;
  } else if (path === "user" && body.action === "forgot_password") {
    enrichedBody.tenantId = TENANT_ID;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const authHeader = req.headers.get("authorization");
  if (authHeader) headers["Authorization"] = authHeader;

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(enrichedBody),
  });

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get("path") || "user";
  const url = `${AUTH_API}/${path}`;

  const headers: Record<string, string> = {};
  const authHeader = req.headers.get("authorization");
  if (authHeader) headers["Authorization"] = authHeader;

  const res = await fetch(url, { method: "GET", headers });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
