/**
 * Server-side helpers for calling the Rabbito CRM API on behalf of a host user.
 *
 * The CRM verifies a Firebase ID token to authenticate requests.
 * When running server-side (e.g. from an API route after a guest books),
 * we don't have the host's browser session. Instead we:
 *
 *   1. Mint a Firebase custom token for the host UID via Admin SDK
 *   2. Exchange it for a real ID token via the Firebase Auth REST API
 *   3. Use that ID token for CRM API calls
 *
 * IMPORTANT: Integrations (Calendar, Gmail) may be connected under ANY of
 * the user's brands, not necessarily the booking's brandId. We search all
 * brands from the user's Firestore profile to find connected integrations.
 */

import { GoogleAuth } from "google-auth-library";
import { adminDb } from "./firebase-admin";

const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

// Google Auth client for generating identity tokens (service-to-service).
// On Cloud Run / Firebase App Hosting the compute SA's identity token is
// generated automatically via the metadata server — no secrets needed.
const googleAuth = new GoogleAuth();
let _idTokenClient: Awaited<ReturnType<GoogleAuth["getIdTokenClient"]>> | null = null;

async function getIdTokenClient() {
  if (!_idTokenClient) {
    _idTokenClient = await googleAuth.getIdTokenClient(CRM_BASE);
  }
  return _idTokenClient;
}

/**
 * Make an authenticated CRM API call on behalf of a host user.
 *
 * Uses a Google Cloud identity token (OIDC) for service-to-service auth.
 * The CRM verifies the token and trusts the X-On-Behalf-Of header to
 * identify the user, since the caller is a trusted service account.
 */
export async function crmFetch<T = unknown>(
  hostUid: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const client = await getIdTokenClient();
  const authHeaders = await client.getRequestHeaders();
  const authObj: Record<string, string> = authHeaders instanceof Headers
    ? Object.fromEntries(authHeaders.entries())
    : authHeaders as Record<string, string>;
  const url = `${CRM_BASE}${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-On-Behalf-Of": hostUid,
    ...authObj,
  };

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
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
 * Get all brand IDs for a user from their CRM-linked brands.
 * Reads from usersblogs collection (source of truth) instead of users.brands
 * which can contain stale/unlinked entries.
 * Returns deduplicated list: [profile.brandId, ...usersblogs keys].
 */
export async function getUserBrandIds(hostUid: string): Promise<string[]> {
  const set = new Set<string>();

  // Primary brand from user profile
  const userDoc = await adminDb.collection("users").doc(hostUid).get();
  if (userDoc.exists) {
    const data = userDoc.data()!;
    if (data.brandId) set.add(data.brandId);
  }

  // CRM-linked brands from usersblogs collection (source of truth)
  const usersblogsDoc = await adminDb.collection("usersblogs").doc(hostUid).get();
  if (usersblogsDoc.exists) {
    const data = usersblogsDoc.data();
    if (data?.blogs && typeof data.blogs === "object") {
      for (const slug of Object.keys(data.blogs)) {
        if (slug) set.add(slug);
      }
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
        hostUid,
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
        hostUid,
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
    hostUid,
    `/v1/integrations/google-calendar/status?brandId=${encodeURIComponent(brandId)}`,
  );
}

export async function createCalendarEvent(
  hostUid: string,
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
    hostUid,
    `/v1/integrations/google-calendar/events`,
    { method: "POST", body: payload },
  );
}

export async function deleteCalendarEvent(
  hostUid: string,
  payload: {
    brandId: string;
    accountKey: string;
    calendarId: string;
    eventId: string;
  },
) {
  return crmFetch<{ ok: true }>(
    hostUid,
    `/v1/integrations/google-calendar/events/delete`,
    { method: "POST", body: payload },
  );
}

export async function getGmailStatus(hostUid: string, brandId: string) {
  return crmFetch<GmailStatusResult>(
    hostUid,
    `/v1/integrations/gmail/status?brandId=${encodeURIComponent(brandId)}`,
  );
}

export async function sendGmail(
  hostUid: string,
  payload: {
    brandId: string;
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
  },
) {
  return crmFetch<{ messageId?: string; ok?: boolean }>(
    hostUid,
    `/v1/integrations/gmail/send`,
    { method: "POST", body: payload },
  );
}

// ─── Meetings API (POST/PUT/DELETE /v1/meetings) ──────────────────

export interface MeetingResult {
  meeting: Record<string, unknown>;
  calendarEventId?: string;
  meetLink?: string;
}

/**
 * Create a meeting in the CRM store. When `calendar` is provided,
 * also creates a Google Calendar event on the specified calendar.
 */
export async function createMeeting(
  hostUid: string,
  payload: {
    brandId: string;
    title: string;
    startTime: string;
    endTime?: string;
    timezone?: string;
    description?: string;
    location?: string;
    guestName?: string;
    guestEmail?: string;
    hostName?: string;
    hostEmail?: string;
    eventTypeName?: string;
    source?: string;
    calendar?: {
      accountKey: string;
      calendarId: string;
      addMeet?: boolean;
      conferenceUrl?: string;
      attendees?: string[];
      notifyAttendees?: boolean;
    };
  },
) {
  return crmFetch<MeetingResult>(hostUid, `/v1/meetings`, {
    method: "POST",
    body: payload,
  });
}

/**
 * Delete a meeting from the CRM store. If the meeting was linked to a
 * Google Calendar event, the calendar event is also deleted.
 */
export async function deleteMeetingRecord(
  hostUid: string,
  meetingId: string,
  brandId: string,
) {
  return crmFetch<{ ok: true }>(
    hostUid,
    `/v1/meetings/${encodeURIComponent(meetingId)}?brandId=${encodeURIComponent(brandId)}`,
    { method: "DELETE" },
  );
}
