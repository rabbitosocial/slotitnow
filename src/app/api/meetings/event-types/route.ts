import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

export async function GET(req: NextRequest) {
  return proxyToMeetings({
    path: "/event-types",
    method: "GET",
    authorization: req.headers.get("authorization"),
  });
}

export async function POST(req: NextRequest) {
  return proxyToMeetings({
    path: "/event-types",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}

export async function PUT(req: NextRequest) {
  return proxyToMeetings({
    path: "/event-types",
    method: "PUT",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  return proxyToMeetings({
    path: `/event-types/${id}`,
    method: "DELETE",
    authorization: req.headers.get("authorization"),
  });
}
