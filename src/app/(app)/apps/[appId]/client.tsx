"use client";

import { use, useState, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Mail,
  Store,
  CheckCircle2,
  Loader2,
  Link2,
  Unplug,
  RefreshCw,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { getApp } from "@/lib/app-store";
import { useAppStatus } from "@/lib/hooks/use-app-status";

// Google Calendar actions
import {
  getGoogleCalendarAuthUrl,
  disconnectGoogleCalendarAccount,
  setGoogleCalendarEnabled,
  refreshGoogleCalendarCalendars,
  type GoogleCalendarAccount,
} from "@/lib/api/google-calendar";

// Gmail actions
import { getGmailAuthUrl, disconnectGmail } from "@/lib/api/gmail";

const APP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "google-calendar": Calendar,
  gmail: Mail,
};

export default function AppDetailClient({
  params,
}: {
  params: Promise<{ appId: string }>;
}) {
  const { appId } = use(params);
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const app = getApp(appId);

  const primaryBrandId = profile?.brandId || profile?.brands?.[0] || "";
  const status = useAppStatus(app?.provider ?? "google-calendar");
  // For new connections use primary brand; for mutations on existing ones use the connected brand
  const connectedBrandId = status.brandId || primaryBrandId;

  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Refetch on window focus (OAuth popup return)
  const refetchAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["gcal-status"] });
    queryClient.invalidateQueries({ queryKey: ["gmail-status"] });
  }, [queryClient]);

  useEffect(() => {
    window.addEventListener("focus", refetchAll);
    return () => window.removeEventListener("focus", refetchAll);
  }, [refetchAll]);

  if (!app) {
    return (
      <div className="max-w-3xl mx-auto text-center py-20">
        <p className="text-muted-foreground">App not found.</p>
        <Link
          href="/apps"
          className="text-primary hover:underline text-sm mt-2 inline-block"
        >
          ← Back to App Store
        </Link>
      </div>
    );
  }

  const Icon = APP_ICONS[app.id] ?? Store;

  // ── Connect ──
  async function handleConnect() {
    if (!primaryBrandId) {
      toast.error("No brand configured — please contact support.");
      return;
    }
    setConnecting(true);
    try {
      if (app!.provider === "google-calendar") {
        const { authUrl } = await getGoogleCalendarAuthUrl(primaryBrandId);
        window.open(authUrl, "_blank");
      } else {
        const { authUrl } = await getGmailAuthUrl(primaryBrandId);
        window.open(authUrl, "_blank");
      }
      toast.info("Complete the sign-in in the new tab, then come back here.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to start connection",
      );
    } finally {
      setConnecting(false);
    }
  }

  // ── Disconnect ──
  async function handleDisconnect() {
    if (!connectedBrandId) return;
    setDisconnecting(true);
    try {
      if (app!.provider === "google-calendar") {
        const account = status.calendarStatus?.accounts?.[0];
        if (account) {
          await disconnectGoogleCalendarAccount({
            brandId: connectedBrandId,
            accountKey: account.accountKey,
          });
        }
      } else {
        await disconnectGmail({ brandId: connectedBrandId });
      }
      refetchAll();
      toast.success(`${app!.name} disconnected`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to disconnect",
      );
    } finally {
      setDisconnecting(false);
    }
  }

  // ── Refresh calendars ──
  async function handleRefreshCalendars(account: GoogleCalendarAccount) {
    if (!connectedBrandId) return;
    setRefreshing(true);
    try {
      await refreshGoogleCalendarCalendars({
        brandId: connectedBrandId,
        accountKey: account.accountKey,
      });
      refetchAll();
      toast.success("Calendars refreshed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to refresh",
      );
    } finally {
      setRefreshing(false);
    }
  }

  // ── Toggle individual calendars ──
  async function handleToggleCalendar(
    account: GoogleCalendarAccount,
    calendarId: string,
    currentlyEnabled: boolean,
  ) {
    if (!connectedBrandId) return;
    const enabledIds = account.calendars
      .filter((c) => (c.id === calendarId ? !currentlyEnabled : c.enabled))
      .map((c) => c.id);
    try {
      await setGoogleCalendarEnabled({
        brandId: connectedBrandId,
        accountKey: account.accountKey,
        enabledCalendarIds: enabledIds,
      });
      refetchAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update calendar",
      );
    }
  }

  // Calendar accounts for the detail view
  const calAccounts = status.calendarStatus?.accounts ?? [];

  return (
    <div className="max-w-3xl mx-auto">
      {/* Back link */}
      <Link
        href="/apps"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        App Store
      </Link>

      {/* Hero card */}
      <div className="bg-card border border-border rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div
            className={`w-16 h-16 rounded-2xl ${app.iconBg} flex items-center justify-center shrink-0`}
          >
            <Icon className={`w-8 h-8 ${app.iconColor}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-2xl font-bold">{app.name}</h2>
              {status.loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              ) : status.connected ? (
                <span className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Connected
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">
                  Not connected
                </span>
              )}
            </div>
            {status.connected && status.email && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {status.email}
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-2">
              {app.description}
            </p>
          </div>
        </div>

        {/* Connect / Disconnect */}
        <div className="mt-6 flex items-center gap-3 flex-wrap">
          {status.connected ? (
            <>
              <button
                onClick={handleConnect}
                disabled={connecting}
                className="flex items-center gap-2 text-sm font-medium border border-border rounded-lg px-4 py-2 hover:bg-muted transition disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                Add another account
              </button>
              <button
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive border border-border rounded-lg px-4 py-2 transition disabled:opacity-50"
              >
                {disconnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Unplug className="w-4 h-4" />
                )}
                Disconnect
              </button>
            </>
          ) : (
            <button
              onClick={handleConnect}
              disabled={connecting || status.loading}
              className="flex items-center gap-2 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 rounded-lg px-5 py-2.5 transition disabled:opacity-50"
            >
              {connecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
              Connect {app.name}
            </button>
          )}
        </div>
      </div>

      {/* Features */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <h3 className="text-lg font-semibold mb-4">What this app does</h3>
        <ul className="space-y-3">
          {app.features.map((feature) => (
            <li key={feature} className="flex items-start gap-3">
              <Check className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
              <span className="text-sm text-muted-foreground">{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Google Calendar — calendar picker */}
      {app.provider === "google-calendar" &&
        status.connected &&
        calAccounts.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-6 mt-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Calendars</h3>
              <button
                onClick={() => handleRefreshCalendars(calAccounts[0])}
                disabled={refreshing}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
            <p className="text-xs text-muted-foreground mb-4">
              Toggle which calendars SlotIt checks for conflicts and writes new
              bookings to.
            </p>

            {calAccounts.map((account) => (
              <div key={account.accountKey}>
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  {account.email}
                </p>
                <div className="space-y-2">
                  {account.calendars.map((cal) => (
                    <label
                      key={cal.id}
                      className="flex items-center gap-3 bg-background border border-border rounded-lg px-4 py-3 cursor-pointer hover:bg-muted/50 transition"
                    >
                      <input
                        type="checkbox"
                        checked={cal.enabled}
                        onChange={() =>
                          handleToggleCalendar(account, cal.id, cal.enabled)
                        }
                        className="accent-primary w-4 h-4"
                      />
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            cal.backgroundColor || cal.color || "#888",
                        }}
                      />
                      <span className="text-sm flex-1 truncate">
                        {cal.summary || cal.displayName || cal.id}
                        {cal.primary && (
                          <span className="text-xs text-muted-foreground ml-1">
                            (primary)
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

      {/* CRM cross-link hint */}
      <div className="mt-5 px-1">
        <p className="text-xs text-muted-foreground leading-relaxed">
          💡 This integration is shared with Rabbito CRM. If you&apos;ve already
          connected {app.name} there, it appears connected here automatically —
          and vice versa. Changes you make in either place are reflected
          everywhere.
        </p>
      </div>
    </div>
  );
}
