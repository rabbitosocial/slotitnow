import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

/** GET /api/meetings/signature — get saved signature settings */
export async function GET(req: NextRequest) {
  return proxyToMeetings({
    path: "/signature",
    method: "GET",
    authorization: req.headers.get("authorization"),
  });
}

/** POST /api/meetings/signature — save signature settings */
export async function POST(req: NextRequest) {
  return proxyToMeetings({
    path: "/signature",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}
