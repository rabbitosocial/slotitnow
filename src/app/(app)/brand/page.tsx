"use client";

import { useState, useMemo } from "react";
import { useUserBrands } from "@/lib/hooks/use-brand";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2, RefreshCw, Search } from "lucide-react";
import BrandEditor from "./BrandEditor";

/** Deterministic color from a string — used when a brand has no logo. */
function slugColor(slug: string): string {
  const palette = [
    "#E24B3A", "#D9A04F", "#4CAF7D", "#7986CB",
    "#AB47BC", "#26A69A", "#EF5350", "#42A5F5",
  ];
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = slug.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}

export default function BrandPage() {
  const { profile, loading: authLoading } = useAuth();
  const { brands, loading: brandsLoading, refresh: refreshBrands } = useUserBrands();
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const loading = authLoading || brandsLoading;

  // Sort: default brand first, then alphabetical
  const sortedBrands = useMemo(
    () =>
      [...brands].sort((a, b) => {
        if (a.slug === profile?.brandId) return -1;
        if (b.slug === profile?.brandId) return 1;
        return a.displayName.localeCompare(b.displayName);
      }),
    [brands, profile?.brandId],
  );

  // Filter by search
  const filteredBrands = useMemo(() => {
    if (!search.trim()) return sortedBrands;
    const q = search.toLowerCase();
    return sortedBrands.filter(
      (b) =>
        b.displayName.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q),
    );
  }, [sortedBrands, search]);

  // Collapse to 8 unless "Show all" is clicked
  const COLLAPSED_LIMIT = 8;
  const visibleBrands = showAll ? filteredBrands : filteredBrands.slice(0, COLLAPSED_LIMIT);
  const hasMore = filteredBrands.length > COLLAPSED_LIMIT && !showAll;

  // Default to first brand
  const activeBrandSlug = activeTab ?? sortedBrands[0]?.slug ?? null;
  const activeBrand = sortedBrands.find((b) => b.slug === activeBrandSlug);

  async function handleRefreshList() {
    setRefreshingList(true);
    try {
      await refreshBrands();
    } finally {
      setRefreshingList(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!sortedBrands.length) {
    return (
      <div className="max-w-4xl mx-auto">
        <h2 className="text-3xl font-bold mb-2">Brands</h2>
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-muted-foreground">
            No brands associated with your account yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-20">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="text-3xl font-bold">Brands</h2>
          <p className="text-muted-foreground mt-1">
            Each brand has its own booking page, signature and voice.
          </p>
        </div>
        <button
          onClick={handleRefreshList}
          disabled={refreshingList}
          className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 text-xs font-medium hover:bg-muted transition shrink-0 text-muted-foreground"
          title="Refresh brand list from server"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? "animate-spin" : ""}`} />
          Sync brands
        </button>
      </div>

      {/* Two-column layout: LHN sidebar + Editor */}
      <div className="flex gap-6 items-start">
        {/* ── Left-Hand Navigation ── */}
        <div className="w-64 shrink-0 hidden md:block">
          {/* Search */}
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowAll(false);
              }}
              placeholder={`Search ${sortedBrands.length} brands`}
              className="w-full bg-card border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          {/* Brand list */}
          <nav className="space-y-0.5">
            {visibleBrands.map((brand) => {
              const isActive = brand.slug === activeBrandSlug;
              const isDefault = brand.slug === profile?.brandId;
              return (
                <button
                  key={brand.slug}
                  onClick={() => setActiveTab(brand.slug)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition ${
                    isActive
                      ? "bg-primary/10"
                      : "hover:bg-muted"
                  }`}
                >
                  {/* Avatar */}
                  {brand.logo ? (
                    <img
                      src={brand.logo}
                      alt=""
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: slugColor(brand.slug) }}
                    >
                      {brand.displayName[0]?.toUpperCase() || "?"}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-sm font-medium truncate ${
                          isActive ? "text-primary" : "text-foreground"
                        }`}
                      >
                        {brand.displayName}
                      </span>
                      {isDefault && (
                        <span className="text-[9px] bg-primary/15 text-primary px-1.5 py-0.5 rounded font-semibold shrink-0 leading-tight">
                          Default
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground truncate block">
                      @{brand.slug}
                    </span>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Show all */}
          {hasMore && (
            <button
              onClick={() => setShowAll(true)}
              className="text-xs text-primary hover:underline mt-2 px-3"
            >
              Show all {filteredBrands.length}
            </button>
          )}
        </div>

        {/* ── Mobile brand picker (shows on small screens) ── */}
        <div className="md:hidden w-full mb-4">
          <select
            value={activeBrandSlug ?? ""}
            onChange={(e) => setActiveTab(e.target.value)}
            className="w-full bg-card border border-border rounded-lg px-3 py-2.5 text-sm"
          >
            {sortedBrands.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.displayName} (@{b.slug})
                {b.slug === profile?.brandId ? " — Default" : ""}
              </option>
            ))}
          </select>
        </div>

        {/* ── Brand Editor ── */}
        <div className="flex-1 min-w-0">
          {activeBrandSlug && activeBrand && (
            <BrandEditor
              key={activeBrandSlug}
              brandId={activeBrandSlug}
              brandName={activeBrand.displayName}
              brandLogo={activeBrand.logo}
              isDefault={activeBrandSlug === profile?.brandId}
            />
          )}
        </div>
      </div>
    </div>
  );
}
