const CRM_DIRECT = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  params?: Record<string, string | undefined>;
  body?: unknown;
  skipAuth?: boolean;
}

function stripUndefined(value: unknown): unknown {
  if (
    !value ||
    typeof value !== "object" ||
    Object.prototype.toString.call(value) !== "[object Object]"
  )
    return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    ),
  );
}

async function getToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("slotit-token");
}

/**
 * Build the full request URL.
 *
 * On the client we route through the Next.js CORS proxy at /api/crm.
 * On the server we call the CRM Cloud Function directly.
 *
 * new URL() requires an absolute base, so on the client we prepend
 * window.location.origin to the proxy path.
 */
function buildUrl(
  path: string,
  brandId?: string,
  params?: Record<string, string | undefined>,
): URL {
  const isClient = typeof window !== "undefined";
  const base = isClient
    ? `${window.location.origin}/api/crm`
    : CRM_DIRECT;

  const normalizedBase = base.endsWith("/") ? base : base + "/";
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(normalizedPath, normalizedBase);

  if (brandId) url.searchParams.set("brandId", brandId);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, value);
    }
  }
  return url;
}

/**
 * Rabbito CRM API client. Requests are authenticated with the rabbito
 * Firebase ID token and carry a brandId query parameter when provided.
 */
export async function apiClient<T>(
  path: string,
  options: RequestOptions & { brandId?: string } = {},
): Promise<T> {
  const { params, body, skipAuth, brandId, ...fetchOptions } = options;
  const sanitizedBody = stripUndefined(body);
  const serializedBody = sanitizedBody ? JSON.stringify(sanitizedBody) : undefined;

  const url = buildUrl(path, brandId, params);

  // Build headers
  const headers: Record<string, string> = {
    ...(fetchOptions.headers as Record<string, string>),
  };

  if (!skipAuth) {
    const token = await getToken();
    if (!token) {
      throw new ApiError(401, "AUTH_REQUIRED", "Authentication required");
    }
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (serializedBody && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url.toString(), {
    ...fetchOptions,
    headers,
    body: serializedBody,
  });

  if (!res.ok) {
    // Retry once on 401 (token may have expired)
    if (res.status === 401 && !skipAuth) {
      const refreshToken = typeof window !== "undefined" ? localStorage.getItem("slotit-refreshToken") : null;
      if (refreshToken) {
        try {
          const refreshRes = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: "user", refreshToken, action: "refresh_Token" }),
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            if (refreshData.id_token) {
              localStorage.setItem("slotit-token", refreshData.id_token);
              if (refreshData.refresh_token) localStorage.setItem("slotit-refreshToken", refreshData.refresh_token);
              headers["Authorization"] = `Bearer ${refreshData.id_token}`;
              const retry = await fetch(url.toString(), {
                ...fetchOptions,
                headers,
                body: serializedBody,
              });
              if (retry.ok) {
                const ct = retry.headers.get("content-type") || "";
                if (ct.includes("json")) return retry.json() as Promise<T>;
                return retry.text() as unknown as T;
              }
            }
          }
        } catch { /* ignore refresh errors */ }
      }
    }

    let errorBody: {
      message?: string;
      code?: string;
      error?: { message?: string; code?: string };
    } = {};
    try {
      errorBody = await res.json();
    } catch {
      // ignore parse errors
    }

    throw new ApiError(
      res.status,
      errorBody.code || errorBody.error?.code || `HTTP_${res.status}`,
      errorBody.message ||
        errorBody.error?.message ||
        `Request failed with status ${res.status}`,
    );
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("json")) return res.json() as Promise<T>;
  return res.text() as unknown as T;
}
