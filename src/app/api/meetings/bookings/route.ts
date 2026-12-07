import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.toString();
  return proxyToMeetings({
    path: "/bookings",
    method: "GET",
    authorization: req.headers.get("authorization"),
    query: query || undefined,
  });
}

export async function POST(req: NextRequest) {
  return proxyToMeetings({
    path: "/bookings",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}

export async function PUT(req: NextRequest) {
  return proxyToMeetings({
    path: "/bookings",
    method: "PUT",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}
