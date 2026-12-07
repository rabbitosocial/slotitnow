"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchBrandData, saveBrandData, type BrandData } from "@/lib/api/brand";

const STORAGE_PREFIX = "slotit-brand-";

function storageKey(brandId: string): string {
  return `${STORAGE_PREFIX}${brandId}`;
}

interface StoredBrand {
  brandId: string;
  data: BrandData;
  fetchedAt: number;
}

function getStoredBrand(brandId: string): BrandData | null {
  try {
    const raw = localStorage.getItem(storageKey(brandId));
    if (!raw) return null;
    const stored: StoredBrand = JSON.parse(raw);
    if (stored.brandId !== brandId) return null;
    return stored.data;
  } catch {
    return null;
  }
}

function setStoredBrand(brandId: string, data: BrandData): void {
  try {
    const stored: StoredBrand = { brandId, data, fetchedAt: Date.now() };
    localStorage.setItem(storageKey(brandId), JSON.stringify(stored));
  } catch {
    // localStorage full or unavailable — silent fail
  }
}

export interface UseBrandReturn {
  brand: BrandData | null;
  brandId: string | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  /** true when brand was not found on the API (new brand) */
  isNew: boolean;
  /** Update a field locally (does NOT call the API) */
  updateField: (field: string, value: unknown) => void;
  /** Save current brand data to the API and update local storage */
  save: () => Promise<void>;
  /** Re-fetch brand from the API and update local storage (the ONLY way to refresh) */
  refresh: () => Promise<void>;
}

/**
 * Local-first brand hook for a specific brandId.
 *
 * On first mount, fetches brand from the API and caches in
 * localStorage (keyed per brandId). All subsequent reads come from
 * local storage. Only refresh() re-fetches from the API.
 */
export function useBrand(brandIdOverride?: string): UseBrandReturn {
  const { profile } = useAuth();
  const brandId = brandIdOverride ?? profile?.brandId ?? null;

  const [brand, setBrand] = useState<BrandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);

  // Reset state when brandId changes
  useEffect(() => {
    if (!brandId) {
      setBrand(null);
      setLoading(false);
      setError(null);
      setIsNew(false);
      return;
    }

    // Check localStorage first
    const cached = getStoredBrand(brandId);
    if (cached) {
      setBrand(cached);
      setLoading(false);
      setError(null);
      setIsNew(false);
      return;
    }

    // No cache — fetch from API (this is the ONE api call per brand)
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const data = await fetchBrandData(brandId!);
        if (cancelled) return;
        setBrand(data);
        setStoredBrand(brandId!, data);
        setIsNew(false);
      } catch (err: unknown) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes("404") || message.includes("not found")) {
          const empty: BrandData = {};
          setBrand(empty);
          setStoredBrand(brandId!, empty);
          setIsNew(true);
        } else {
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [brandId]);

  const updateField = useCallback(
    (field: string, value: unknown) => {
      setBrand((prev) => {
        const updated = { ...prev, [field]: value } as BrandData;
        if (brandId) setStoredBrand(brandId, updated);
        return updated;
      });
    },
    [brandId],
  );

  const save = useCallback(async () => {
    if (!brandId || !brand) return;
    setSaving(true);
    setError(null);
    try {
      await saveBrandData({ brandId, ...brand });
      setStoredBrand(brandId, brand);
      setIsNew(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      throw err;
    } finally {
      setSaving(false);
    }
  }, [brandId, brand]);

  const refresh = useCallback(async () => {
    if (!brandId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBrandData(brandId);
      setBrand(data);
      setStoredBrand(brandId, data);
      setIsNew(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("404") || message.includes("not found")) {
        const empty: BrandData = {};
        setBrand(empty);
        setStoredBrand(brandId, empty);
        setIsNew(true);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }, [brandId]);

  return { brand, brandId, loading, saving, error, isNew, updateField, save, refresh };
}

/**
 * Returns the list of all brand IDs from the user's profile.
 * Deduplicates brandId + brands[].
 */
export function useBrandIds(): string[] {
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
