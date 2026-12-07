/**
 * Server-side helpers for calling the Rabbito CRM API.
 *
 * Authentication uses the CRM's X-API-KEY header (service-to-service),
 * which the CRM firebaseAuth middleware accepts as an alternative to
 * Firebase ID tokens. No custom token minting or exchange needed.
 *
 * IMPORTANT: Integrations (Calendar, Gmail) may be connected under ANY of
 * the user's brands, not necessarily the booking's brandId. We search all
 * brands from the user's Firestore profile to find connected integrations.
 */

import { adminDb } from "./firebase-admin";

const CRM_API_KEY = process.env.CRM_API_KEY!;
const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

/**
 * Make an authenticated CRM API call using the service API key.
 */
export async function crmFetch<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const url = `${CRM_BASE}${path}`;

  const res = await fetch(url, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": CRM_API_KEY,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`CRM API error ${res.status}: ${errBody}`);
  }

  return res.json() as Promise<T>;
}

// ─── Types ────────────────────────────────────────────────────────

export interface CalendarAccount {
  accountKey: string;
  email: string;
  calendars: Array<{
    id: string;
    enabled: boolean;
    accessRole?: string;
    primary?: boolean;
    summary?: string;
  }>;
}

export interface CalendarStatusResult {
  accounts: CalendarAccount[];
}

export interface GmailStatusResult {
  connected: boolean;
  email?: string;
}

export interface CalendarEventResult {
  eventId?: string;
  meeting?: { meetLink?: string; conferenceUrl?: string; hangoutLink?: string };
  htmlLink?: string;
}

// ─── Brand resolution ─────────────────────────────────────────────

/**
 * Get all brand IDs for a user from their Firestore profile.
 * Returns deduplicated list: [profile.brandId, ...profile.brands].
 */
export async function getUserBrandIds(hostUid: string): Promise<string[]> {
  const userDoc = await adminDb.collection("users").doc(hostUid).get();
  if (!userDoc.exists) return [];
  const data = userDoc.data()!;
  const set = new Set<string>();
  if (data.brandId) set.add(data.brandId);
  if (Array.isArray(data.brands)) {
    for (const b of data.brands) {
      if (b) set.add(b);
    }
  }
  return Array.from(set);
}

/**
 * Find the first brand that has Google Calendar connected.
 * Returns the status + brandId, or null if none connected.
 */
export async function findConnectedCalendar(
  hostUid: string,
  primaryBrandId?: string,
): Promise<{ brandId: string; status: CalendarStatusResult } | null> {
  const brands = await getUserBrandIds(hostUid);

  // Check primary brand first for speed
  if (primaryBrandId && brands.includes(primaryBrandId)) {
    const idx = brands.indexOf(primaryBrandId);
    brands.splice(idx, 1);
    brands.unshift(primaryBrandId);
  }

  for (const brandId of brands) {
    try {
      const status = await crmFetch<CalendarStatusResult>(
        `/v1/integrations/google-calendar/status?brandId=${encodeURIComponent(brandId)}`,
      );
      if (status.accounts && status.accounts.length > 0) {
        return { brandId, status };
      }
    } catch {
      // skip failed brand
    }
  }
  return null;
}

/**
 * Find the first brand that has Gmail connected.
 * Returns the status + brandId, or null if none connected.
 */
export async function findConnectedGmail(
  hostUid: string,
  primaryBrandId?: string,
): Promise<{ brandId: string; status: GmailStatusResult } | null> {
  const brands = await getUserBrandIds(hostUid);

  if (primaryBrandId && brands.includes(primaryBrandId)) {
    const idx = brands.indexOf(primaryBrandId);
    brands.splice(idx, 1);
    brands.unshift(primaryBrandId);
  }

  for (const brandId of brands) {
    try {
      const status = await crmFetch<GmailStatusResult>(
        `/v1/integrations/gmail/status?brandId=${encodeURIComponent(brandId)}`,
      );
      if (status.connected) {
        return { brandId, status };
      }
    } catch {
      // skip failed brand
    }
  }
  return null;
}

// ─── Direct API calls (when brandId is already known) ─────────────

export async function getCalendarStatus(hostUid: string, brandId: string) {
  return crmFetch<CalendarStatusResult>(
    `/v1/integrations/google-calendar/status?brandId=${encodeURIComponent(brandId)}`,
  );
}

export async function createCalendarEvent(
  payload: {
    brandId: string;
    accountKey: string;
    calendarId: string;
    title: string;
    description?: string;
    start: string;
    end: string;
    timezone?: string;
    attendees?: string[];
    addMeet?: boolean;
    notifyAttendees?: boolean;
  },
) {
  return crmFetch<CalendarEventResult>(
    `/v1/integrations/google-calendar/events`,
    { method: "POST", body: payload },
  );
}

export async function deleteCalendarEvent(
  payload: {
    brandId: string;
    accountKey: string;
    calendarId: string;
    eventId: string;
  },
) {
  return crmFetch<{ ok: true }>(
    `/v1/integrations/google-calendar/events/delete`,
    { method: "POST", body: payload },
  );
}

export async function getGmailStatus(hostUid: string, brandId: string) {
  return crmFetch<GmailStatusResult>(
    `/v1/integrations/gmail/status?brandId=${encodeURIComponent(brandId)}`,
  );
}

export async function sendGmail(
  payload: {
    brandId: string;
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
  },
) {
  return crmFetch<{ messageId?: string; ok?: boolean }>(
    `/v1/integrations/gmail/send`,
    { method: "POST", body: payload },
  );
}
