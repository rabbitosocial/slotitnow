import { NextRequest } from "next/server";
import { proxyToMeetings } from "@/lib/meetings-proxy";

/** POST /api/meetings/upload — upload avatar (convert FormData to base64 for the Cloud Function) */
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("file") as File;
  if (!file) {
    return new Response(JSON.stringify({ error: "file required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const base64 = buffer.toString("base64");
  const ext = file.name.split(".").pop() || "png";

  return proxyToMeetings({
    path: "/upload",
    method: "POST",
    authorization: req.headers.get("authorization"),
    body: { image: base64, contentType: file.type, ext },
  });
}

/** DELETE /api/meetings/upload — delete avatar */
export async function DELETE(req: NextRequest) {
  return proxyToMeetings({
    path: "/upload",
    method: "DELETE",
    authorization: req.headers.get("authorization"),
    body: await req.json(),
  });
}
