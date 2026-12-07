import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

export async function GET(req: NextRequest) {
  return proxyToMeetings({
    path: "/availability",
    method: "GET",
    authorization: req.headers.get("authorization"),
  });
}

export async function PUT(req: NextRequest) {
  return proxyToMeetings({
    path: "/availability",
    method: "PUT",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}

export async function POST(req: NextRequest) {
  return proxyToMeetings({
    path: "/availability",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}
