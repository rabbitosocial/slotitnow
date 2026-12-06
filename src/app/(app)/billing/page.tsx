"use client";

import { useAuth } from "@/contexts/AuthContext";
import { STRIPE_PRODUCTS } from "@/lib/stripe";
import { Check, Crown, Sparkles } from "lucide-react";

export default function BillingPage() {
  const { profile } = useAuth();
  const currentPlan = profile?.plan || "free";

  const tiers = [
    { key: "free" as const, ...STRIPE_PRODUCTS.free, icon: Check },
    { key: "pro" as const, ...STRIPE_PRODUCTS.pro, icon: Sparkles },
    { key: "team" as const, ...STRIPE_PRODUCTS.team, icon: Crown },
  ];

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-3xl font-bold">Billing</h2>
        <p className="text-muted-foreground mt-1">
          Manage your subscription and billing
        </p>
      </div>

      {/* Current Plan */}
      <div className="bg-card border border-border rounded-xl p-6 mb-8">
        <h3 className="text-lg font-semibold mb-2">Current Plan</h3>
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
      </div>

      {/* Plan Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((tier) => {
          const isCurrent = tier.key === currentPlan;
          const isUpgrade =
            (currentPlan === "free" && tier.key !== "free") ||
            (currentPlan === "pro" && tier.key === "team");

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
                <button className="w-full bg-primary text-primary-foreground hover:opacity-90 py-2.5 rounded-lg font-medium transition text-sm">
                  Upgrade to {tier.name}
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
