import { apiClient } from "./client";

// Google Calendar OAuth integration client. Multi-account server-side flow:
// fetch an auth URL → redirect → Google bounces back to the backend callback
// which stores the account + calendars.

export interface GoogleCalendarCalendar {
  id: string;
  summary: string;
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  accessRole?: string;
  enabled: boolean;
  displayName?: string;
  color?: string;
}

export interface GoogleCalendarAccount {
  accountKey: string;
  email: string;
  connectedAt?: string;
  calendars: GoogleCalendarCalendar[];
}

export interface GoogleCalendarStatus {
  accounts: GoogleCalendarAccount[];
}

export async function getGoogleCalendarAuthUrl(
  brandId: string,
  returnUri?: string,
): Promise<{ authUrl: string }> {
  return apiClient<{ authUrl: string }>(
    "/v1/integrations/google-calendar/auth-url",
    { params: { brandId, returnUri } },
  );
}

export async function getGoogleCalendarStatus(
  brandId: string,
): Promise<GoogleCalendarStatus> {
  return apiClient<GoogleCalendarStatus>(
    "/v1/integrations/google-calendar/status",
    { params: { brandId } },
  );
}

export async function setGoogleCalendarEnabled(input: {
  brandId: string;
  accountKey: string;
  enabledCalendarIds: string[];
}): Promise<{ account: GoogleCalendarAccount }> {
  return apiClient<{ account: GoogleCalendarAccount }>(
    "/v1/integrations/google-calendar/calendars",
    { method: "PUT", body: input },
  );
}

export async function refreshGoogleCalendarCalendars(input: {
  brandId: string;
  accountKey: string;
}): Promise<{ account: GoogleCalendarAccount }> {
  return apiClient<{ account: GoogleCalendarAccount }>(
    "/v1/integrations/google-calendar/calendars/refresh",
    { method: "POST", body: input },
  );
}

export async function disconnectGoogleCalendarAccount(input: {
  brandId: string;
  accountKey: string;
}): Promise<{ ok: true }> {
  return apiClient<{ ok: true }>(
    "/v1/integrations/google-calendar/disconnect",
    { method: "POST", body: input },
  );
}

export interface GoogleCalendarSyncResult {
  accounts: Array<{
    accountKey: string;
    email: string;
    error?: string;
    calendars: Array<{
      calendarId: string;
      upserted: number;
      skippedDuplicates: number;
      fullResync: boolean;
      error?: string;
    }>;
  }>;
}

export async function syncGoogleCalendar(input: {
  brandId: string;
  accountKey?: string;
}): Promise<GoogleCalendarSyncResult> {
  return apiClient<GoogleCalendarSyncResult>(
    "/v1/integrations/google-calendar/sync",
    { method: "POST", body: input },
  );
}

// -- Event write-back (create / update / delete) --

export interface GoogleCalendarEventInput {
  brandId: string;
  accountKey: string;
  calendarId: string;
  title: string;
  description?: string;
  location?: string;
  locationLat?: number;
  locationLng?: number;
  locationPlaceId?: string;
  addMeet?: boolean;
  conferenceUrl?: string;
  recurrence?: string[];
  recurringEventId?: string;
  applyRecurrence?: boolean;
  notifyAttendees?: boolean;
  start: string; // ISO datetime
  end: string;
  allDay?: boolean;
  timezone?: string;
  attendees?: string[];
}

export async function createGoogleCalendarEvent(
  input: GoogleCalendarEventInput,
): Promise<{ eventId?: string; meeting?: unknown }> {
  return apiClient("/v1/integrations/google-calendar/events", {
    method: "POST",
    body: input,
  });
}

export async function updateGoogleCalendarEvent(
  input: GoogleCalendarEventInput & { eventId: string },
): Promise<{ eventId?: string; meeting?: unknown }> {
  return apiClient("/v1/integrations/google-calendar/events", {
    method: "PUT",
    body: input,
  });
}

export async function deleteGoogleCalendarEvent(input: {
  brandId: string;
  accountKey: string;
  calendarId: string;
  eventId: string;
  scope?: "single" | "all";
  recurringEventId?: string;
}): Promise<{ ok: true }> {
  return apiClient("/v1/integrations/google-calendar/events/delete", {
    method: "POST",
    body: input,
  });
}

// ─── Brand → Calendar Mapping ─────────────────────────────────────────

export interface CalendarMapping {
  integrationBrandId: string;
  accountKey: string;
  calendarId: string;
}

export type CalendarMappings = Record<string, CalendarMapping>;

/** Fetch all brand → calendar mappings for the current user. */
export async function getCalendarMappings(): Promise<CalendarMappings> {
  const res = await fetch("/api/calendar/mappings", {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to fetch calendar mappings: ${res.status}`);
  const data = (await res.json()) as { mappings: CalendarMappings };
  return data.mappings;
}

/** Save or clear a brand → calendar mapping. */
export async function setCalendarMapping(
  brandId: string,
  mapping: CalendarMapping | null,
): Promise<CalendarMappings> {
  const body = mapping
    ? { brandId, ...mapping }
    : { brandId, clear: true };
  const res = await fetch("/api/calendar/mappings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeaders()),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error || `Failed to save calendar mapping: ${res.status}`);
  }
  const data = (await res.json()) as { mappings: CalendarMappings };
  return data.mappings;
}

/** Build auth headers for direct SlotIt API calls (not CRM). */
async function authHeaders(): Promise<Record<string, string>> {
  const { auth } = await import("@/lib/firebase");
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

// Writable calendars across all connected accounts (accessRole owner/writer),
// for the event editor's calendar picker.
export function writableCalendars(
  status: GoogleCalendarStatus | undefined,
): Array<{
  accountKey: string;
  accountEmail: string;
  calendarId: string;
  label: string;
  color?: string;
}> {
  if (!status) return [];
  const out: Array<{
    accountKey: string;
    accountEmail: string;
    calendarId: string;
    label: string;
    color?: string;
  }> = [];
  for (const acc of status.accounts) {
    for (const cal of acc.calendars) {
      if (cal.enabled === false) continue;
      if (cal.accessRole === "owner" || cal.accessRole === "writer") {
        out.push({
          accountKey: acc.accountKey,
          accountEmail: acc.email,
          calendarId: cal.id,
          label: cal.primary
            ? `${acc.email} (primary)`
            : `${cal.summary} · ${acc.email}`,
          color: cal.backgroundColor,
        });
      }
    }
  }
  return out;
}
