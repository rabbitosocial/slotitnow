"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import {
  getGoogleCalendarStatus,
  type GoogleCalendarStatus,
} from "@/lib/api/google-calendar";
import { getGmailStatus, type GmailStatus } from "@/lib/api/gmail";

export interface AppStatus {
  connected: boolean;
  email?: string;
  loading: boolean;
  /** Raw calendar data when available */
  calendarStatus?: GoogleCalendarStatus;
  /** Raw gmail data when available */
  gmailStatus?: GmailStatus;
}

/**
 * Fetch the connection status for a CRM integration provider.
 * Returns a normalised `AppStatus` regardless of the provider.
 */
export function useAppStatus(provider: "google-calendar" | "gmail"): AppStatus {
  const { profile } = useAuth();
  const brandId = profile?.brandId || profile?.brands?.[0] || "";

  const calQuery = useQuery({
    queryKey: ["gcal-status", brandId],
    enabled: !!brandId && provider === "google-calendar",
    queryFn: () => getGoogleCalendarStatus(brandId),
    staleTime: 60_000,
  });

  const gmailQuery = useQuery({
    queryKey: ["gmail-status", brandId],
    enabled: !!brandId && provider === "gmail",
    queryFn: () => getGmailStatus(brandId),
    staleTime: 60_000,
  });

  if (provider === "google-calendar") {
    const accounts = calQuery.data?.accounts ?? [];
    return {
      connected: accounts.length > 0,
      email: accounts[0]?.email,
      loading: calQuery.isLoading,
      calendarStatus: calQuery.data,
    };
  }

  return {
    connected: gmailQuery.data?.connected === true,
    email: gmailQuery.data?.email,
    loading: gmailQuery.isLoading,
    gmailStatus: gmailQuery.data,
  };
}

/**
 * Fetch statuses for all providers in one go (used by the App Store grid).
 */
export function useAllAppStatuses(): Record<string, AppStatus> {
  const { profile } = useAuth();
  const brandId = profile?.brandId || profile?.brands?.[0] || "";

  const calQuery = useQuery({
    queryKey: ["gcal-status", brandId],
    enabled: !!brandId,
    queryFn: () => getGoogleCalendarStatus(brandId),
    staleTime: 60_000,
  });

  const gmailQuery = useQuery({
    queryKey: ["gmail-status", brandId],
    enabled: !!brandId,
    queryFn: () => getGmailStatus(brandId),
    staleTime: 60_000,
  });

  const calAccounts = calQuery.data?.accounts ?? [];

  return {
    "google-calendar": {
      connected: calAccounts.length > 0,
      email: calAccounts[0]?.email,
      loading: calQuery.isLoading,
      calendarStatus: calQuery.data,
    },
    gmail: {
      connected: gmailQuery.data?.connected === true,
      email: gmailQuery.data?.email,
      loading: gmailQuery.isLoading,
      gmailStatus: gmailQuery.data,
    },
  };
}
