"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { STRIPE_PRODUCTS } from "@/lib/stripe";
import { Check, Crown, Sparkles, Loader2, ExternalLink } from "lucide-react";

type PlanKey = "free" | "pro" | "team";

export default function BillingPage() {
  const { profile, getToken } = useAuth();
  const currentPlan = (profile?.plan || "free") as PlanKey;
  const [upgrading, setUpgrading] = useState<PlanKey | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [error, setError] = useState("");

  const tiers = [
    { key: "free" as const, ...STRIPE_PRODUCTS.free, icon: Check },
    { key: "pro" as const, ...STRIPE_PRODUCTS.pro, icon: Sparkles },
    { key: "team" as const, ...STRIPE_PRODUCTS.team, icon: Crown },
  ];

  async function handleUpgrade(plan: PlanKey) {
    setError("");
    setUpgrading(plan);

    try {
      const token = getToken();
      if (!token) {
        setError("Please log in to upgrade.");
        setUpgrading(null);
        return;
      }

      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });

      const data = await res.json();

      if (!res.ok || !data.url) {
        setError(data.message || "Failed to start checkout. Please try again.");
        setUpgrading(null);
        return;
      }

      window.location.href = data.url;
    } catch {
      setError("Something went wrong. Please try again.");
      setUpgrading(null);
    }
  }

  async function handleManageSubscription() {
    setError("");
    setOpeningPortal(true);

    try {
      const token = getToken();
      if (!token) {
        setError("Please log in.");
        setOpeningPortal(false);
        return;
      }

      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok || !data.url) {
        setError(data.message || "Failed to open billing portal.");
        setOpeningPortal(false);
        return;
      }

      window.location.href = data.url;
    } catch {
      setError("Something went wrong. Please try again.");
      setOpeningPortal(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-3xl font-bold">Billing</h2>
        <p className="text-muted-foreground mt-1">
          Manage your subscription and billing
        </p>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg px-4 py-3 text-sm mb-6">
          {error}
        </div>
      )}

      {/* Current Plan */}
      <div className="bg-card border border-border rounded-xl p-6 mb-8">
        <h3 className="text-lg font-semibold mb-2">Current Plan</h3>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold capitalize">{currentPlan}</span>
            {currentPlan === "free" && (
              <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full">
                Free forever
              </span>
            )}
            {currentPlan !== "free" && (
              <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full">
                Active
              </span>
            )}
          </div>
          {currentPlan !== "free" && (
            <button
              onClick={handleManageSubscription}
              disabled={openingPortal}
              className="inline-flex items-center gap-2 text-sm text-accent hover:underline disabled:opacity-50"
            >
              {openingPortal ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              Manage Subscription
            </button>
          )}
        </div>
        {profile?.stripeSubscriptionId && (
          <p className="text-xs text-muted-foreground mt-2">
            Subscription ID: {profile.stripeSubscriptionId}
          </p>
        )}
      </div>

      {/* Plan Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((tier) => {
          const isCurrent = tier.key === currentPlan;
          const isUpgrade =
            (currentPlan === "free" && tier.key !== "free") ||
            (currentPlan === "pro" && tier.key === "team");
          const isLoading = upgrading === tier.key;

          return (
            <div
              key={tier.key}
              className={`rounded-xl p-6 ${
                isCurrent
                  ? "bg-card border-2 border-primary"
                  : "bg-card border border-border"
              }`}
            >
              <div className="flex items-center gap-2 mb-3">
                <tier.icon className="w-5 h-5 text-primary" />
                <h4 className="font-semibold">{tier.name}</h4>
              </div>
              <div className="mb-4">
                <span className="text-3xl font-bold">
                  {tier.price === 0 ? "Free" : `$${tier.price}`}
                </span>
                {tier.price > 0 && (
                  <span className="text-muted-foreground text-sm">/mo</span>
                )}
              </div>
              <ul className="space-y-2 mb-6">
                {tier.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <Check className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              {isCurrent ? (
                <div className="text-center py-2.5 rounded-lg bg-primary/10 text-primary text-sm font-medium">
                  Current Plan
                </div>
              ) : isUpgrade ? (
                <button
                  onClick={() => handleUpgrade(tier.key)}
                  disabled={!!upgrading}
                  className="w-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 py-2.5 rounded-lg font-medium transition text-sm flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Redirecting…
                    </>
                  ) : (
                    `Upgrade to ${tier.name}`
                  )}
                </button>
              ) : (
                <div className="text-center py-2.5 rounded-lg text-muted-foreground text-sm">
                  —
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground text-center mt-6">
        Payments processed securely by Stripe. Cancel anytime.
      </p>
    </div>
  );
}
