"use client";

import { useQueries } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import {
  getGoogleCalendarStatus,
  type GoogleCalendarStatus,
  type GoogleCalendarAccount,
} from "@/lib/api/google-calendar";
import { getGmailStatus, type GmailStatus } from "@/lib/api/gmail";
import { useMemo } from "react";

export interface AppStatus {
  connected: boolean;
  email?: string;
  loading: boolean;
  /** Which brandId is connected (first found) */
  brandId?: string;
  /** Raw calendar data when available (merged across brands) */
  calendarStatus?: GoogleCalendarStatus;
  /** Raw gmail data when available (first connected brand) */
  gmailStatus?: GmailStatus;
}

/**
 * Deduplicate brand IDs from profile.brandId + profile.brands[].
 */
function useBrandIds(): string[] {
  const { profile } = useAuth();
  return useMemo(() => {
    const set = new Set<string>();
    if (profile?.brandId) set.add(profile.brandId);
    if (profile?.brands) {
      for (const b of profile.brands) {
        if (b) set.add(b);
      }
    }
    return Array.from(set);
  }, [profile?.brandId, profile?.brands]);
}

/**
 * Fetch the connection status for a CRM integration provider across ALL brands.
 * If any brand has the integration connected, it shows as connected.
 */
export function useAppStatus(provider: "google-calendar" | "gmail"): AppStatus {
  const brandIds = useBrandIds();

  const calQueries = useQueries({
    queries: brandIds.map((brandId) => ({
      queryKey: ["gcal-status", brandId],
      enabled: provider === "google-calendar",
      queryFn: () => getGoogleCalendarStatus(brandId),
      staleTime: 60_000,
    })),
  });

  const gmailQueries = useQueries({
    queries: brandIds.map((brandId) => ({
      queryKey: ["gmail-status", brandId],
      enabled: provider === "gmail",
      queryFn: () => getGmailStatus(brandId),
      staleTime: 60_000,
    })),
  });

  if (provider === "google-calendar") {
    const loading = calQueries.some((q) => q.isLoading);
    // Merge accounts from all brands
    const allAccounts: GoogleCalendarAccount[] = [];
    let connectedBrandId: string | undefined;
    let mergedStatus: GoogleCalendarStatus | undefined;

    for (let i = 0; i < calQueries.length; i++) {
      const data = calQueries[i].data;
      if (data?.accounts?.length) {
        if (!connectedBrandId) {
          connectedBrandId = brandIds[i];
          mergedStatus = data;
        }
        allAccounts.push(...data.accounts);
      }
    }

    return {
      connected: allAccounts.length > 0,
      email: allAccounts[0]?.email,
      loading,
      brandId: connectedBrandId,
      calendarStatus: mergedStatus
        ? { ...mergedStatus, accounts: allAccounts }
        : undefined,
    };
  }

  // Gmail
  const loading = gmailQueries.some((q) => q.isLoading);
  for (let i = 0; i < gmailQueries.length; i++) {
    const data = gmailQueries[i].data;
    if (data?.connected) {
      return {
        connected: true,
        email: data.email,
        loading,
        brandId: brandIds[i],
        gmailStatus: data,
      };
    }
  }

  return {
    connected: false,
    loading,
    gmailStatus: gmailQueries[0]?.data,
  };
}

/**
 * Fetch statuses for all providers across all brands (used by the App Store grid).
 */
export function useAllAppStatuses(): Record<string, AppStatus> {
  const brandIds = useBrandIds();

  const calQueries = useQueries({
    queries: brandIds.map((brandId) => ({
      queryKey: ["gcal-status", brandId],
      queryFn: () => getGoogleCalendarStatus(brandId),
      staleTime: 60_000,
    })),
  });

  const gmailQueries = useQueries({
    queries: brandIds.map((brandId) => ({
      queryKey: ["gmail-status", brandId],
      queryFn: () => getGmailStatus(brandId),
      staleTime: 60_000,
    })),
  });

  // Calendar — merge all accounts
  const calLoading = calQueries.some((q) => q.isLoading);
  const allCalAccounts: GoogleCalendarAccount[] = [];
  let calBrandId: string | undefined;
  let calMergedStatus: GoogleCalendarStatus | undefined;

  for (let i = 0; i < calQueries.length; i++) {
    const data = calQueries[i].data;
    if (data?.accounts?.length) {
      if (!calBrandId) {
        calBrandId = brandIds[i];
        calMergedStatus = data;
      }
      allCalAccounts.push(...data.accounts);
    }
  }

  // Gmail — first connected brand wins
  const gmailLoading = gmailQueries.some((q) => q.isLoading);
  let gmailConnected = false;
  let gmailEmail: string | undefined;
  let gmailBrandId: string | undefined;
  let gmailData: GmailStatus | undefined;

  for (let i = 0; i < gmailQueries.length; i++) {
    const data = gmailQueries[i].data;
    if (data?.connected) {
      gmailConnected = true;
      gmailEmail = data.email;
      gmailBrandId = brandIds[i];
      gmailData = data;
      break;
    }
  }

  return {
    "google-calendar": {
      connected: allCalAccounts.length > 0,
      email: allCalAccounts[0]?.email,
      loading: calLoading,
      brandId: calBrandId,
      calendarStatus: calMergedStatus
        ? { ...calMergedStatus, accounts: allCalAccounts }
        : undefined,
    },
    gmail: {
      connected: gmailConnected,
      email: gmailEmail,
      loading: gmailLoading,
      brandId: gmailBrandId,
      gmailStatus: gmailData,
    },
  };
}
