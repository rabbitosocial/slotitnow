"use client";

import Link from "next/link";

import {
  Mail,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Store,
} from "lucide-react";
import { APP_STORE, type AppDefinition } from "@/lib/app-store";
import { useAllAppStatuses, type AppStatus } from "@/lib/hooks/use-app-status";
import GoogleCalendarIcon from "@/components/icons/GoogleCalendarIcon";
import GmailIcon from "@/components/icons/GmailIcon";

/** Branded icon components for known apps */
const APP_ICON_COMPONENTS: Record<string, React.ComponentType<{ size?: number }>> = {
  "google-calendar": GoogleCalendarIcon,
  gmail: GmailIcon,
};
/** Fallback Lucide icons */
const APP_LUCIDE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gmail: Mail,
};

const CATEGORY_LABELS: Record<string, string> = {
  productivity: "Productivity",
  communication: "Communication",
  scheduling: "Scheduling",
};

function AppCard({
  app,
  status,
}: {
  app: AppDefinition;
  status: AppStatus;
}) {
  const BrandedIcon = APP_ICON_COMPONENTS[app.id];
  const LucideIcon = APP_LUCIDE_ICONS[app.id] ?? Store;
  return (
    <Link
      href={`/apps/${app.id}`}
      className="group bg-card border border-border rounded-xl p-5 hover:border-primary/40 hover:shadow-md transition flex flex-col"
    >
      {/* Header row */}
      <div className="flex items-start gap-4">
        {BrandedIcon ? (
          <div className="w-12 h-12 flex items-center justify-center shrink-0">
            <BrandedIcon size={44} />
          </div>
        ) : (
          <div className={`w-12 h-12 rounded-xl ${app.iconBg} flex items-center justify-center shrink-0`}>
            <LucideIcon className={`w-6 h-6 ${app.iconColor}`} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold truncate">{app.name}</h3>
            {status.loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground shrink-0" />
            ) : status.connected ? (
              <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 shrink-0">
                <CheckCircle2 className="w-3 h-3" />
                Connected
              </span>
            ) : null}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {CATEGORY_LABELS[app.category] ?? app.category}
          </span>
        </div>
      </div>

      {/* Description */}
      <p className="text-sm text-muted-foreground mt-3 line-clamp-2 flex-1">
        {app.shortDescription}
      </p>

      {/* Connected email hint */}
      {status.connected && status.email && (
        <p className="text-xs text-muted-foreground mt-2 truncate">
          {status.email}
        </p>
      )}

      {/* Footer */}
      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
        <span className="text-xs font-medium text-primary group-hover:underline flex items-center gap-1">
          {status.connected ? "Manage" : "Connect"}
          <ArrowRight className="w-3 h-3" />
        </span>
        {app.requiresPlan && (
          <span className="text-[10px] uppercase tracking-wider font-semibold text-primary/70 bg-primary/10 px-2 py-0.5 rounded-full">
            {app.requiresPlan}
          </span>
        )}
      </div>
    </Link>
  );
}

export default function AppStorePage() {
  const statuses = useAllAppStatuses();

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <Store className="w-7 h-7 text-primary" />
          <h2 className="text-3xl font-bold">App Store</h2>
        </div>
        <p className="text-muted-foreground mt-1">
          Connect your favourite tools to supercharge your booking workflow.
          Apps you've already connected in Rabbito CRM will appear as connected
          here too.
        </p>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {APP_STORE.map((app) => (
          <AppCard
            key={app.id}
            app={app}
            status={statuses[app.provider] ?? { connected: false, loading: true }}
          />
        ))}
      </div>

      {/* Coming soon teaser */}
      <div className="mt-8 text-center">
        <p className="text-sm text-muted-foreground">
          More apps coming soon — Zoom, Microsoft Teams, Stripe Payments and more.
        </p>
      </div>
    </div>
  );
}
