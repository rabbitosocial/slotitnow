"use client";

import { useState } from "react";
import { useUserBrands } from "@/lib/hooks/use-brand";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2, RefreshCw } from "lucide-react";
import BrandEditor from "./BrandEditor";

export default function BrandPage() {
  const { profile, loading: authLoading } = useAuth();
  const { brands, loading: brandsLoading, refresh: refreshBrands } = useUserBrands();
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);

  const loading = authLoading || brandsLoading;

  // Sort: default brand first, then alphabetical
  const sortedBrands = [...brands].sort((a, b) => {
    if (a.slug === profile?.brandId) return -1;
    if (b.slug === profile?.brandId) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  // Default to first brand (which will be the default brand after sort)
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
        <h2 className="text-3xl font-bold mb-2">Brand</h2>
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-muted-foreground">
            No brands associated with your account yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto pb-20">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="text-3xl font-bold">Brand</h2>
          <p className="text-muted-foreground mt-1">
            Manage your brand identities used across booking pages and
            communications.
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

      {/* Brand tabs */}
      <div className="flex items-center gap-1 border-b border-border mb-6 overflow-x-auto">
        {sortedBrands.map((brand) => {
          const isActive = brand.slug === activeBrandSlug;
          const isDefault = brand.slug === profile?.brandId;
          return (
            <button
              key={brand.slug}
              onClick={() => setActiveTab(brand.slug)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {brand.logo && (
                <img
                  src={brand.logo}
                  alt=""
                  className="w-5 h-5 rounded-full object-cover"
                />
              )}
              <span>{brand.displayName}</span>
              {isDefault && (
                <span className="text-[10px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-full font-medium">
                  Default
                </span>
              )}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t" />
              )}
            </button>
          );
        })}
      </div>

      {/* Brand editor for the active tab */}
      {activeBrandSlug && activeBrand && (
        <BrandEditor
          key={activeBrandSlug}
          brandId={activeBrandSlug}
          brandName={activeBrand.displayName}
          isDefault={activeBrandSlug === profile?.brandId}
        />
      )}
    </div>
  );
}
