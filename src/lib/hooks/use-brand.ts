"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchBrandData,
  saveBrandData,
  fetchUserBlogs,
  type BrandData,
  type UserBlog,
} from "@/lib/api/brand";

/* ─── localStorage helpers ─── */

const BRAND_PREFIX = "slotit-brand-";
const BLOGS_KEY = "slotit-user-blogs";

function storageKey(brandId: string): string {
  return `${BRAND_PREFIX}${brandId}`;
}

interface StoredBrand {
  brandId: string;
  data: BrandData;
  fetchedAt: number;
}

interface StoredBlogs {
  blogs: UserBlog[];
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
    // localStorage full or unavailable
  }
}

function getStoredBlogs(): UserBlog[] | null {
  try {
    const raw = localStorage.getItem(BLOGS_KEY);
    if (!raw) return null;
    const stored: StoredBlogs = JSON.parse(raw);
    return stored.blogs;
  } catch {
    return null;
  }
}

function setStoredBlogs(blogs: UserBlog[]): void {
  try {
    const stored: StoredBlogs = { blogs, fetchedAt: Date.now() };
    localStorage.setItem(BLOGS_KEY, JSON.stringify(stored));
  } catch {
    // ignore
  }
}

/* ─── useBrand: single brand editor ─── */

export interface UseBrandReturn {
  brand: BrandData | null;
  brandId: string | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  isNew: boolean;
  updateField: (field: string, value: unknown) => void;
  save: () => Promise<void>;
  refresh: () => Promise<void>;
}

/**
 * Local-first brand hook for a specific brandId.
 *
 * On first mount, checks localStorage. If not cached, makes ONE API call
 * to fetch brand data, then caches. Only refresh() re-fetches.
 */
export function useBrand(brandIdOverride?: string): UseBrandReturn {
  const { profile } = useAuth();
  const brandId = brandIdOverride ?? profile?.brandId ?? null;

  const [brand, setBrand] = useState<BrandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    if (!brandId) {
      setBrand(null);
      setLoading(false);
      setError(null);
      setIsNew(false);
      return;
    }

    const cached = getStoredBrand(brandId);
    if (cached) {
      setBrand(cached);
      setLoading(false);
      setError(null);
      setIsNew(false);
      return;
    }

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

/* ─── useUserBrands: all brands for the user ─── */

export interface UseUserBrandsReturn {
  brands: UserBlog[];
  loading: boolean;
  error: string | null;
  /** Re-fetch brand list from the API and update local storage */
  refresh: () => Promise<void>;
}

/**
 * Local-first hook for the user's brand list.
 *
 * Fetches from the guest API once, caches in localStorage.
 * Only refresh() re-fetches. This is the source of truth for brand tabs.
 */
export function useUserBrands(): UseUserBrandsReturn {
  const { user, profile } = useAuth();
  const [brands, setBrands] = useState<UserBlog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Linked brand slugs from the user profile — the source of truth for
  // which brands this user actually has access to.  The guest API's
  // /user/blogs endpoint returns ALL blogs for admin users, so we filter
  // against this set to show only linked brands.
  const linkedSlugs = profile?.brands ?? [];
  const defaultSlug = profile?.brandId;

  /** Keep only blogs whose slug appears in the user's linked brands. */
  function filterLinked(blogs: UserBlog[]): UserBlog[] {
    if (!linkedSlugs.length && !defaultSlug) return blogs; // no profile yet — pass-through
    const allowed = new Set(linkedSlugs);
    if (defaultSlug) allowed.add(defaultSlug);
    const filtered = blogs.filter((b) => allowed.has(b.slug));
    return filtered.length > 0 ? filtered : blogs; // fall back if filter empties
  }

  useEffect(() => {
    if (!user) {
      setBrands([]);
      setLoading(false);
      return;
    }

    const cached = getStoredBlogs();
    if (cached) {
      setBrands(filterLinked(cached));
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function load() {
      try {
        const blogs = await fetchUserBlogs();
        if (cancelled) return;
        setStoredBlogs(blogs); // cache the full list
        setBrands(filterLinked(blogs));
      } catch (err: unknown) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, defaultSlug, linkedSlugs.length]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const blogs = await fetchUserBlogs();
      setStoredBlogs(blogs);
      setBrands(filterLinked(blogs));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultSlug, linkedSlugs.length]);

  return { brands, loading, error, refresh };
}
