"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchBrandData, saveBrandData, type BrandData } from "@/lib/api/brand";

const STORAGE_KEY = "slotit-brand-data";
const STORAGE_BRAND_ID_KEY = "slotit-brand-id";

interface StoredBrand {
  brandId: string;
  data: BrandData;
  fetchedAt: number;
}

function getStoredBrand(brandId: string): BrandData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored: StoredBrand = JSON.parse(raw);
    // Only return if brandId matches
    if (stored.brandId !== brandId) return null;
    return stored.data;
  } catch {
    return null;
  }
}

function setStoredBrand(brandId: string, data: BrandData): void {
  try {
    const stored: StoredBrand = { brandId, data, fetchedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    localStorage.setItem(STORAGE_BRAND_ID_KEY, brandId);
  } catch {
    // localStorage full or unavailable — silent fail
  }
}

function clearStoredBrand(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_BRAND_ID_KEY);
  } catch {
    // ignore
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
 * Local-first brand hook.
 *
 * On first mount (per session), fetches brand from the API and caches in
 * localStorage. All subsequent reads come from local storage.
 * Only the refresh() function re-fetches from the API.
 */
export function useBrand(): UseBrandReturn {
  const { profile } = useAuth();
  const brandId = profile?.brandId ?? null;

  const [brand, setBrand] = useState<BrandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);

  // Initial load: check localStorage first, then fetch from API once
  useEffect(() => {
    if (!brandId) {
      setLoading(false);
      return;
    }

    const cached = getStoredBrand(brandId);
    if (cached) {
      setBrand(cached);
      setLoading(false);
      return;
    }

    // No cache — fetch from API (this is the ONE api call)
    let cancelled = false;

    async function load() {
      try {
        const data = await fetchBrandData(brandId!);
        if (cancelled) return;
        setBrand(data);
        setStoredBrand(brandId!, data);
        setIsNew(false);
      } catch (err: unknown) {
        if (cancelled) return;
        // If 404 or similar, treat as new brand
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
      // Update local storage with saved state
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
