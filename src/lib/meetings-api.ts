/**
 * Centralized meetings service API client for server-side use.
 *
 * All SlotItNow server routes use this instead of direct Firebase Admin SDK calls.
 * Three auth modes:
 *   - Authenticated: forwards user's Bearer token
 *   - Internal: uses X-Internal-Key for service-to-service calls
 *   - Public: no auth required
 */

const MEETINGS_API =
  process.env.MEETINGS_API_URL ||
  "https://us-central1-rabbito.cloudfunctions.net/meetings";

const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || "";

// ─── Core fetch helpers ───────────────────────────────────────────

async function meetingsFetch<T = unknown>(
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
): Promise<T> {
  const url = `${MEETINGS_API}${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Meetings API ${res.status}: ${errBody}`);
  }

  return res.json() as Promise<T>;
}

/** Authenticated call — forwards the user's Bearer token */
export async function meetingsAuth<T = unknown>(
  bearerToken: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  return meetingsFetch<T>(path, {
    ...options,
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
}

/** Internal call — uses X-Internal-Key for service-to-service */
export async function meetingsInternal<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  return meetingsFetch<T>(path, {
    ...options,
    headers: { "X-Internal-Key": INTERNAL_API_KEY },
  });
}

/** Public call — no auth required */
export async function meetingsPublic<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  return meetingsFetch<T>(path, options);
}

// ─── Typed helpers ────────────────────────────────────────────────

export interface UserProfile {
  uid: string;
  email?: string;
  displayName?: string;
  username?: string;
  plan?: string;
  brandId?: string;
  brands?: string[];
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  calendarMappings?: Record<string, { integrationBrandId: string; accountKey: string; calendarId: string }>;
  gmailMappings?: Record<string, { integrationBrandId: string; accountKey?: string }>;
  emailTemplates?: Record<string, unknown>;
  brandDesignations?: Record<string, string>;
  signatureSettings?: Record<string, unknown>;
  timezone?: string;
  bio?: string;
  avatarUrl?: string;
  onboardingComplete?: boolean;
  [key: string]: unknown;
}

export interface PublicData {
  profile: UserProfile;
  eventTypes: Array<{ id: string; [key: string]: unknown }>;
  availability: Array<{ id: string; [key: string]: unknown }>;
  bookings: Array<{ id: string; [key: string]: unknown }>;
  matchedBrand: string | null;
}

export interface BookingData {
  id: string;
  hostUid: string;
  brandId?: string;
  eventTypeId: string;
  guestName: string;
  guestEmail: string;
  guestTimezone?: string;
  startTime: string;
  endTime: string;
  cancelToken?: string;
  status: string;
  meetLink?: string;
  googleEventId?: string;
  calendarBrandId?: string;
  calendarAccountKey?: string;
  calendarId?: string;
  crmMeetingId?: string;
  isNowMode?: boolean;
  notes?: string;
  [key: string]: unknown;
}

/** Get authenticated user's profile */
export async function getProfile(bearerToken: string): Promise<UserProfile> {
  const res = await meetingsAuth<{ profile: UserProfile }>(bearerToken, "/profile");
  return res.profile;
}

/** Update authenticated user's profile */
export async function updateProfile(bearerToken: string, data: Record<string, unknown>): Promise<void> {
  await meetingsAuth(bearerToken, "/profile", { method: "PUT", body: data });
}

/** Get public user data by slug or uid */
export async function getPublicData(opts: { slug?: string; uid?: string }): Promise<PublicData> {
  const params = opts.uid ? `uid=${encodeURIComponent(opts.uid)}` : `slug=${encodeURIComponent(opts.slug!)}`;
  return meetingsPublic<PublicData>(`/public?${params}`);
}

/** Get a booking by id + cancelToken (public) */
export async function getBooking(bookingId: string, cancelToken: string): Promise<BookingData> {
  const res = await meetingsPublic<{ booking: BookingData }>(
    `/bookings?bookingId=${encodeURIComponent(bookingId)}&cancelToken=${encodeURIComponent(cancelToken)}`,
  );
  return res.booking;
}

/** Update a booking (with cancelToken for guest auth, or Bearer for host auth) */
export async function updateBooking(
  data: Record<string, unknown>,
  auth?: { bearerToken?: string; cancelToken?: string },
): Promise<void> {
  if (auth?.bearerToken) {
    await meetingsAuth(auth.bearerToken, "/bookings", { method: "PUT", body: data });
  } else {
    await meetingsPublic("/bookings", { method: "PUT", body: data });
  }
}

/** Update user by uid (internal, e.g. from Stripe webhook) */
export async function updateUserInternal(uid: string, data: Record<string, unknown>): Promise<void> {
  await meetingsInternal(`/internal/user/${encodeURIComponent(uid)}`, { method: "PUT", body: data });
}

/** Get all brand slugs for a user (internal) */
export async function getUserBrands(uid: string): Promise<string[]> {
  const res = await meetingsInternal<{ brands: string[] }>(`/user-brands?uid=${encodeURIComponent(uid)}`);
  return res.brands;
}

/** Get busy times (public) */
export async function getBusyTimes(
  hostUid: string,
  brandId: string,
  timeMin: string,
  timeMax: string,
): Promise<Array<{ start: string; end: string }>> {
  const params = new URLSearchParams({ hostUid, brandId, timeMin, timeMax });
  const res = await meetingsPublic<{ busy: Array<{ start: string; end: string }> }>(`/busy?${params}`);
  return res.busy;
}
