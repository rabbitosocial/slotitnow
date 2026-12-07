"use client";

import { useState } from "react";
import { useBrandIds } from "@/lib/hooks/use-brand";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";
import BrandEditor from "./BrandEditor";

export default function BrandPage() {
  const { profile, loading: authLoading } = useAuth();
  const brandIds = useBrandIds();
  const [activeTab, setActiveTab] = useState<string | null>(null);

  // Default to first brand once loaded
  const activeBrandId = activeTab ?? brandIds[0] ?? null;

  if (authLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!brandIds.length) {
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
      <div className="mb-6">
        <h2 className="text-3xl font-bold">Brand</h2>
        <p className="text-muted-foreground mt-1">
          Manage your brand identities used across booking pages and
          communications.
        </p>
      </div>

      {/* Brand tabs */}
      {brandIds.length > 1 && (
        <div className="flex items-center gap-1 border-b border-border mb-6 overflow-x-auto">
          {brandIds.map((id) => {
            const isActive = id === activeBrandId;
            const isDefault = id === profile?.brandId;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`relative px-4 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="capitalize">{id}</span>
                {isDefault && (
                  <span className="ml-1.5 text-[10px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-full font-medium">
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
      )}

      {/* Brand editor for the active tab */}
      {activeBrandId && (
        <BrandEditor
          key={activeBrandId}
          brandId={activeBrandId}
          isDefault={activeBrandId === profile?.brandId}
        />
      )}
    </div>
  );
}
