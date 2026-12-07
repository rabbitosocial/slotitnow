"use client";

import { useQueries } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useUserBrands } from "@/lib/hooks/use-brand";
import {
  getGoogleCalendarStatus,
  type GoogleCalendarStatus,
  type GoogleCalendarAccount,
} from "@/lib/api/google-calendar";
import { getGmailStatus, type GmailStatus } from "@/lib/api/gmail";
import { useMemo } from "react";

/** A calendar account annotated with the brandId it was fetched from. */
export interface CalendarAccountWithBrand extends GoogleCalendarAccount {
  brandId: string;
}

/** A Gmail account annotated with the brandId it was fetched from. */
export interface GmailAccountWithBrand {
  brandId: string;
  email: string;
  accountKey?: string;
}

export interface AppStatus {
  connected: boolean;
  email?: string;
  loading: boolean;
  /** Which brandId is connected (first found) */
  brandId?: string;
  /** Calendar accounts merged across all brands, each tagged with its source brandId */
  calendarAccounts: CalendarAccountWithBrand[];
  /** Gmail accounts merged across all brands, each tagged with its source brandId */
  gmailAccounts: GmailAccountWithBrand[];
  /** Raw gmail data when available (first connected brand) */
  gmailStatus?: GmailStatus;
}

/**
 * Deduplicate brand IDs from profile.brandId + profile.brands[].
 */
function useBrandIds(): string[] {
  const { profile } = useAuth();
  const { brands: userBlogs } = useUserBrands();
  return useMemo(() => {
    const set = new Set<string>();
    if (profile?.brandId) set.add(profile.brandId);
    // CRM-linked brands from usersblogs collection (source of truth)
    for (const blog of userBlogs) {
      if (blog.slug) set.add(blog.slug);
    }
    return Array.from(set);
  }, [profile?.brandId, userBlogs]);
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
    const allAccounts: CalendarAccountWithBrand[] = [];
    let connectedBrandId: string | undefined;

    for (let i = 0; i < calQueries.length; i++) {
      const data = calQueries[i].data;
      if (data?.accounts?.length) {
        if (!connectedBrandId) connectedBrandId = brandIds[i];
        for (const acct of data.accounts) {
          allAccounts.push({ ...acct, brandId: brandIds[i] });
        }
      }
    }

    return {
      connected: allAccounts.length > 0,
      email: allAccounts[0]?.email,
      loading,
      brandId: connectedBrandId,
      calendarAccounts: allAccounts,
      gmailAccounts: [],
    };
  }

  // Gmail — merge accounts across all brands
  const loading = gmailQueries.some((q) => q.isLoading);
  const allGmailAccounts: GmailAccountWithBrand[] = [];
  let gmailBrandIdFirst: string | undefined;
  let gmailStatusFirst: GmailStatus | undefined;

  for (let i = 0; i < gmailQueries.length; i++) {
    const data = gmailQueries[i].data;
    if (data?.connected) {
      if (!gmailBrandIdFirst) {
        gmailBrandIdFirst = brandIds[i];
        gmailStatusFirst = data;
      }
      // If the status has multi-account data, use it
      if (data.accounts?.length) {
        for (const acc of data.accounts) {
          allGmailAccounts.push({
            brandId: brandIds[i],
            email: acc.email,
            accountKey: acc.accountKey,
          });
        }
      } else if (data.email) {
        // Single-account fallback
        allGmailAccounts.push({
          brandId: brandIds[i],
          email: data.email,
        });
      }
    }
  }

  if (allGmailAccounts.length > 0) {
    return {
      connected: true,
      email: allGmailAccounts[0]?.email,
      loading,
      brandId: gmailBrandIdFirst,
      calendarAccounts: [],
      gmailAccounts: allGmailAccounts,
      gmailStatus: gmailStatusFirst,
    };
  }

  return {
    connected: false,
    loading,
    calendarAccounts: [],
    gmailAccounts: [],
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

  // Calendar — merge all accounts with brandId tags
  const calLoading = calQueries.some((q) => q.isLoading);
  const allCalAccounts: CalendarAccountWithBrand[] = [];
  let calBrandId: string | undefined;

  for (let i = 0; i < calQueries.length; i++) {
    const data = calQueries[i].data;
    if (data?.accounts?.length) {
      if (!calBrandId) calBrandId = brandIds[i];
      for (const acct of data.accounts) {
        allCalAccounts.push({ ...acct, brandId: brandIds[i] });
      }
    }
  }

  // Gmail — merge accounts across all brands
  const gmailLoading = gmailQueries.some((q) => q.isLoading);
  const allGmailAccts: GmailAccountWithBrand[] = [];
  let gmailBrandId: string | undefined;
  let gmailData: GmailStatus | undefined;

  for (let i = 0; i < gmailQueries.length; i++) {
    const data = gmailQueries[i].data;
    if (data?.connected) {
      if (!gmailBrandId) {
        gmailBrandId = brandIds[i];
        gmailData = data;
      }
      if (data.accounts?.length) {
        for (const acc of data.accounts) {
          allGmailAccts.push({
            brandId: brandIds[i],
            email: acc.email,
            accountKey: acc.accountKey,
          });
        }
      } else if (data.email) {
        allGmailAccts.push({
          brandId: brandIds[i],
          email: data.email,
        });
      }
    }
  }

  return {
    "google-calendar": {
      connected: allCalAccounts.length > 0,
      email: allCalAccounts[0]?.email,
      loading: calLoading,
      brandId: calBrandId,
      calendarAccounts: allCalAccounts,
      gmailAccounts: [],
    },
    gmail: {
      connected: allGmailAccts.length > 0,
      email: allGmailAccts[0]?.email,
      loading: gmailLoading,
      brandId: gmailBrandId,
      calendarAccounts: [],
      gmailAccounts: allGmailAccts,
      gmailStatus: gmailData,
    },
  };
}
