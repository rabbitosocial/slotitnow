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
  returnUri?: string,
): Promise<{ authUrl: string }> {
  return apiClient<{ authUrl: string }>(
    "/v1/integrations/gmail/auth-url",
    { params: { brandId, returnUri } },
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
  accountKey?: string;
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
function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("slotit-token") : null;
  if (!token) return {};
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

// ─── Email Template Customization ─────────────────────────────────────────

export interface EmailTemplateSettings {
  confirmationSubject?: string;
  hostNotificationSubject?: string;
  greeting?: string;
  hostGreeting?: string;
  accentColor?: string;
  bgColor?: string;
  footerText?: string;
  showRabbitoBranding?: boolean;
}

/** Fetch email template settings for the current user. */
export async function getEmailTemplates(): Promise<EmailTemplateSettings> {
  const res = await fetch("/api/email-templates", {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to fetch email templates: ${res.status}`);
  const data = (await res.json()) as { templates: EmailTemplateSettings };
  return data.templates;
}

/** Save email template settings. */
export async function saveEmailTemplates(
  templates: EmailTemplateSettings,
): Promise<EmailTemplateSettings> {
  const res = await fetch("/api/email-templates", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify(templates),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || `Failed to save templates: ${res.status}`);
  }
  const data = (await res.json()) as { templates: EmailTemplateSettings };
  return data.templates;
}

// ─── Brand Designations ──────────────────────────────────────────────────────

export type BrandDesignations = Record<string, string>;

/** Fetch brand designations for the current user. */
export async function getBrandDesignations(): Promise<BrandDesignations> {
  const res = await fetch("/api/brand-designations", {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to fetch designations: ${res.status}`);
  const data = (await res.json()) as { designations: BrandDesignations };
  return data.designations;
}

/** Save brand designations. */
export async function saveBrandDesignations(
  designations: BrandDesignations,
): Promise<BrandDesignations> {
  const res = await fetch("/api/brand-designations", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify({ designations }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || `Failed to save designations: ${res.status}`);
  }
  const data = (await res.json()) as { designations: BrandDesignations };
  return data.designations;
}

// ─── Gmail Signature Upload ──────────────────────────────────────────────────

export interface UploadGmailSignatureResult {
  ok: boolean;
  sendAsEmail?: string;
  isDefault?: boolean;
  error?: string;
  detail?: string;
}

/** Upload signature HTML to Gmail, making it the default signature. */
export async function uploadGmailSignature(
  signatureHtml: string,
  brandId: string,
): Promise<UploadGmailSignatureResult> {
  const res = await fetch("/api/meetings/signature/upload-gmail", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify({ signatureHtml, brandId }),
  });
  const data = (await res.json()) as UploadGmailSignatureResult;
  if (!res.ok) {
    throw new Error(data.error || data.detail || `Upload failed: ${res.status}`);
  }
  return data;
}

/** Save signature settings to meetings backend. */
export async function saveSignatureSettings(settings: {
  brandSlug: string;
  style: string;
  showLogo: boolean;
  showBookingLink: boolean;
  showSlotIt: boolean;
  signatureHtml: string;
}): Promise<{ ok: boolean }> {
  const res = await fetch("/api/meetings/signature", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify(settings),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || `Failed to save: ${res.status}`);
  }
  return res.json() as Promise<{ ok: boolean }>;
}

/** Fetch saved signature settings from meetings backend. */
export async function getSignatureSettings(): Promise<Record<string, {
  style: string;
  showLogo: boolean;
  showBookingLink: boolean;
  showSlotIt: boolean;
  signatureHtml: string;
}>> {
  const res = await fetch("/api/meetings/signature", {
    headers: await authHeaders(),
  });
  if (!res.ok) return {};
  const data = (await res.json()) as { settings: Record<string, any> };
  return data.settings || {};
}

// ─── Brand → Gmail Mapping ───────────────────────────────────────────────────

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
