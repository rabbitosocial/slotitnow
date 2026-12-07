/**
 * Proxy helper for forwarding requests to the meetings Cloud Function.
 * All meeting-related API routes delegate to the production service.
 */

const MEETINGS_API =
  process.env.MEETINGS_API_URL ||
  "https://us-central1-rabbito.cloudfunctions.net/meetings";

export interface ProxyOptions {
  /** Upstream path, e.g. "/event-types" */
  path: string;
  /** HTTP method */
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Pass-through query string (already encoded) */
  query?: string;
  /** Authorization header value from the inbound request */
  authorization?: string | null;
  /** JSON body (for POST/PUT) */
  body?: unknown;
  /** Content-Type override (default: application/json) */
  contentType?: string;
}

export async function proxyToMeetings(opts: ProxyOptions): Promise<Response> {
  const url = `${MEETINGS_API}${opts.path}${opts.query ? `?${opts.query}` : ""}`;

  const headers: Record<string, string> = {};
  if (opts.authorization) headers["Authorization"] = opts.authorization;
  if (opts.body !== undefined) {
    headers["Content-Type"] = opts.contentType || "application/json";
  }

  const res = await fetch(url, {
    method: opts.method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  // Stream the response back with the same status and content-type
  const data = await res.text();
  return new Response(data, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}
