import { apiClient } from "./client";

// Gmail OAuth integration client. Same multi-account server-side pattern
// as Google Calendar: fetch auth URL → redirect → Google bounces back to
// CRM callback which stores the account tokens.

export interface GmailAccount {
  accountKey: string;
  email: string;
  connectedAt?: string;
}

export interface GmailStatus {
  connected: boolean;
  accounts?: GmailAccount[];
  email?: string;
}

export async function getGmailAuthUrl(
  brandId: string,
): Promise<{ authUrl: string }> {
  return apiClient<{ authUrl: string }>(
    "/v1/integrations/gmail/auth-url",
    { params: { brandId } },
  );
}

export async function getGmailStatus(
  brandId: string,
): Promise<GmailStatus> {
  return apiClient<GmailStatus>(
    "/v1/integrations/gmail/status",
    { params: { brandId } },
  );
}

export async function disconnectGmail(input: {
  brandId: string;
}): Promise<{ ok: true }> {
  return apiClient<{ ok: true }>(
    "/v1/integrations/gmail/disconnect",
    { method: "POST", body: input },
  );
}

// ─── Brand → Gmail Mapping ────────────────────────────────────────────

export interface GmailMapping {
  integrationBrandId: string;
  accountKey?: string;
}

export type GmailMappings = Record<string, GmailMapping>;

/** Build auth headers for direct SlotIt API calls (not CRM). */
async function authHeaders(): Promise<Record<string, string>> {
  const { auth } = await import("@/lib/firebase");
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

/** Fetch all brand → Gmail mappings for the current user. */
export async function getGmailMappings(): Promise<GmailMappings> {
  const res = await fetch("/api/gmail/mappings", {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to fetch Gmail mappings: ${res.status}`);
  const data = (await res.json()) as { mappings: GmailMappings };
  return data.mappings;
}

/** Save or clear a brand → Gmail mapping. */
export async function setGmailMapping(
  brandId: string,
  mapping: GmailMapping | null,
): Promise<GmailMappings> {
  const body = mapping
    ? { brandId, ...mapping }
    : { brandId, clear: true };
  const res = await fetch("/api/gmail/mappings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || `Failed to save Gmail mapping: ${res.status}`);
  }
  const data = (await res.json()) as { mappings: GmailMappings };
  return data.mappings;
}
