import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.toString();
  return proxyToMeetings({
    path: "/public",
    method: "GET",
    query: query || undefined,
  });
}
