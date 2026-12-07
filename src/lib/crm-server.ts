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
 * This is safe because the Admin SDK is only available server-side and
 * the custom token is short-lived (1 hour).
 */

import { adminAuth } from "./firebase-admin";

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCpe7CQr9pinlaI5dA2_Z_c6ZKUXdkT0Ms";
const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

/**
 * Get a fresh Firebase ID token for a given user UID.
 * Uses Admin SDK custom token → REST API exchange.
 */
export async function getIdTokenForUser(uid: string): Promise<string> {
  // 1. Create a custom token
  const customToken = await adminAuth.createCustomToken(uid);

  // 2. Exchange it for an ID token via Firebase Auth REST API
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to exchange custom token: ${res.status} ${err}`);
  }

  const data = (await res.json()) as { idToken: string };
  return data.idToken;
}

/**
 * Make an authenticated CRM API call on behalf of a host user.
 */
export async function crmFetch<T = unknown>(
  hostUid: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = await getIdTokenForUser(hostUid);
  const url = `${CRM_BASE}${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${token}`,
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

/**
 * Check Google Calendar integration status for a brand.
 */
export async function getCalendarStatus(hostUid: string, brandId: string) {
  return crmFetch<{
    accounts: Array<{
      accountKey: string;
      email: string;
      calendars: Array<{
        id: string;
        enabled: boolean;
        accessRole?: string;
        primary?: boolean;
        summary?: string;
      }>;
    }>;
  }>(hostUid, `/v1/integrations/google-calendar/status?brandId=${encodeURIComponent(brandId)}`);
}

/**
 * Create a Google Calendar event with optional Meet link.
 */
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
  return crmFetch<{
    eventId?: string;
    meeting?: { meetLink?: string; conferenceUrl?: string; hangoutLink?: string };
  }>(hostUid, `/v1/integrations/google-calendar/events`, {
    method: "POST",
    body: payload,
  });
}

/**
 * Check Gmail integration status for a brand.
 */
export async function getGmailStatus(hostUid: string, brandId: string) {
  return crmFetch<{ connected: boolean; email?: string }>(
    hostUid,
    `/v1/integrations/gmail/status?brandId=${encodeURIComponent(brandId)}`,
  );
}

/**
 * Send an email via the host's connected Gmail account.
 */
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
