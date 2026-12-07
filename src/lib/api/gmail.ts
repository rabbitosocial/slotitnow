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
