import { auth } from "@/lib/firebase";

// Proxy through Next.js API route to avoid CORS issues with the CRM API
const BASE_URL = typeof window !== "undefined" ? "/api/crm" : "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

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
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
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

  // Build URL
  const normalizedBase = BASE_URL.endsWith("/") ? BASE_URL : BASE_URL + "/";
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(normalizedPath, normalizedBase);

  if (brandId) url.searchParams.set("brandId", brandId);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, value);
    }
  }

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
      const freshToken = await auth.currentUser?.getIdToken(true);
      if (freshToken) {
        headers["Authorization"] = `Bearer ${freshToken}`;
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
