import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.toString();
  return proxyToMeetings({
    path: "/username",
    method: "GET",
    query: query || undefined,
  });
}

export async function POST(req: NextRequest) {
  return proxyToMeetings({
    path: "/username",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}
