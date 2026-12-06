import { apiClient } from "./client";

export type MeetingSource = "calendly" | "google" | "manual" | "other";
export type MeetingStatus = "scheduled" | "canceled";

export interface MeetingLocation {
  type:
    | "google_meet"
    | "zoom"
    | "microsoft_teams"
    | "phone"
    | "in_person"
    | "custom"
    | "other";
  joinUrl?: string;
  text?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
}

export interface Meeting {
  meetingId: string;
  source: MeetingSource;
  externalId?: string;
  status: MeetingStatus;
  title: string;
  startTime: string;
  endTime?: string;
  timezone?: string;
  location?: MeetingLocation;
  meetLink?: string;
  guestName?: string;
  guestEmail?: string;
  contactId?: string | null;
  hostName?: string;
  hostEmail?: string;
  accountKey?: string;
  accountEmail?: string;
  calendarId?: string;
  calendarName?: string;
  calendarColor?: string;
  recurringEventId?: string;
  eventTypeName?: string;
  canceledReason?: string;
  created_at: string;
  updated_at: string;
}

export interface ListMeetingsParams {
  brandId: string;
  contactId?: string;
  source?: MeetingSource;
  status?: MeetingStatus;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
  orderBy?: string;
  direction?: "asc" | "desc";
}

export interface ListMeetingsResponse {
  data: Meeting[];
  pagination: { hasMore: boolean; nextCursor: string | null; limit: number };
}

export async function listMeetings(
  params: ListMeetingsParams,
): Promise<ListMeetingsResponse> {
  return apiClient<ListMeetingsResponse>("/v1/meetings", {
    brandId: params.brandId,
    params: {
      contactId: params.contactId,
      source: params.source,
      status: params.status,
      from: params.from,
      to: params.to,
      cursor: params.cursor,
      limit: params.limit !== undefined ? String(params.limit) : undefined,
      orderBy: params.orderBy,
      direction: params.direction,
    },
  });
}
