"use client";

import { use, useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  Mail,
  Store,
  CheckCircle2,
  Loader2,
  Link2,
  RefreshCw,
  Check,
  Trash2,
  Palette,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { getApp } from "@/lib/app-store";
import GoogleCalendarIcon from "@/components/icons/GoogleCalendarIcon";
import GmailIcon from "@/components/icons/GmailIcon";
import {
  useAppStatus,
  type CalendarAccountWithBrand,
} from "@/lib/hooks/use-app-status";
import { useUserBrands } from "@/lib/hooks/use-brand";
import {
  getCalendarMappings,
  setCalendarMapping,
  type CalendarMappings,
  type CalendarMapping,
} from "@/lib/api/google-calendar";
import {
  getGmailMappings,
  setGmailMapping,
  getEmailTemplates,
  saveEmailTemplates,
  getBrandDesignations,
  saveBrandDesignations,
  type GmailMappings,
  type GmailMapping,
  type EmailTemplateSettings,
  type BrandDesignations,
} from "@/lib/api/gmail";

// Google Calendar actions
import {
  getGoogleCalendarAuthUrl,
  disconnectGoogleCalendarAccount,
  setGoogleCalendarEnabled,
  refreshGoogleCalendarCalendars,
} from "@/lib/api/google-calendar";

// Gmail actions
import { getGmailAuthUrl, disconnectGmail } from "@/lib/api/gmail";
import type { GmailAccountWithBrand } from "@/lib/hooks/use-app-status";

/** App icon components — branded SVGs for known apps, Lucide fallback */
const APP_ICON_COMPONENTS: Record<string, React.ComponentType<{ size?: number }>> = {
  "google-calendar": GoogleCalendarIcon,
  gmail: GmailIcon,
};
const APP_LUCIDE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gmail: Mail,
};

/** Brand color palette for visual mapping */
const BRAND_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  mazrnow:  { bg: "bg-purple-100 dark:bg-purple-900/40", text: "text-purple-700 dark:text-purple-300", dot: "bg-purple-500" },
  choudhry: { bg: "bg-blue-100 dark:bg-blue-900/40",   text: "text-blue-700 dark:text-blue-300",   dot: "bg-blue-500" },
  media:    { bg: "bg-green-100 dark:bg-green-900/40",  text: "text-green-700 dark:text-green-300",  dot: "bg-green-500" },
  rabbito:  { bg: "bg-orange-100 dark:bg-orange-900/40",text: "text-orange-700 dark:text-orange-300",dot: "bg-orange-500" },
  hbhm:     { bg: "bg-rose-100 dark:bg-rose-900/40",   text: "text-rose-700 dark:text-rose-300",   dot: "bg-rose-500" },
};
const DEFAULT_BRAND_COLOR = { bg: "bg-gray-100 dark:bg-gray-800", text: "text-gray-700 dark:text-gray-300", dot: "bg-gray-500" };
function brandColor(brandId: string) {
  return BRAND_COLORS[brandId] || DEFAULT_BRAND_COLOR;
}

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
  const connectedBrandId = status.brandId || primaryBrandId;

  const [connecting, setConnecting] = useState(false);
  const [connectBrandId, setConnectBrandId] = useState("");
  const [disconnectingKey, setDisconnectingKey] = useState<string | null>(null);
  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const [calendarMappings, setCalendarMappings] = useState<CalendarMappings>({});
  const [gmailMappings, setGmailMappingsState] = useState<GmailMappings>({});
  const [savingMapping, setSavingMapping] = useState<string | null>(null);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateSettings>({});
  const [emailTemplatesLoaded, setEmailTemplatesLoaded] = useState(false);
  const [brandDesignations, setBrandDesignations] = useState<BrandDesignations>({});
  const [designationsLoaded, setDesignationsLoaded] = useState(false);

  const calAccounts = status.calendarAccounts;
  const gmailAccounts = status.gmailAccounts;

  // All brands the user has — CRM-linked brands (source of truth from usersblogs)
  const { brands: userBlogs } = useUserBrands();
  const userBrandIds = useMemo(() => {
    const set = new Set<string>();
    if (profile?.brandId) set.add(profile.brandId);
    // CRM-linked brands from usersblogs collection
    for (const blog of userBlogs) {
      if (blog.slug) set.add(blog.slug);
    }
    // Also include brands from connected calendar accounts
    for (const acc of calAccounts) {
      if (acc.brandId) set.add(acc.brandId);
    }
    return Array.from(set);
  }, [profile?.brandId, userBlogs, calAccounts]);

  // Brands that don't yet have a Google Calendar account connected
  const unconnectedCalBrands = useMemo(() => {
    const connectedBrands = new Set(calAccounts.map((a) => a.brandId));
    return userBrandIds.filter((b) => !connectedBrands.has(b));
  }, [userBrandIds, calAccounts]);

  // Brands that don't yet have a Gmail account connected
  const unconnectedGmailBrands = useMemo(() => {
    const connectedBrands = new Set(gmailAccounts.map((a) => a.brandId));
    return userBrandIds.filter((b) => !connectedBrands.has(b));
  }, [userBrandIds, gmailAccounts]);

  // Fetch calendar + gmail mappings on mount
  useEffect(() => {
    getCalendarMappings()
      .then(setCalendarMappings)
      .catch(() => {}); // silent — not critical on first load
    getGmailMappings()
      .then(setGmailMappingsState)
      .catch(() => {});
    getEmailTemplates()
      .then((t) => { setEmailTemplates(t); setEmailTemplatesLoaded(true); })
      .catch(() => setEmailTemplatesLoaded(true));
    getBrandDesignations()
      .then((d) => { setBrandDesignations(d); setDesignationsLoaded(true); })
      .catch(() => setDesignationsLoaded(true));
  }, []);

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

  const BrandedIcon = APP_ICON_COMPONENTS[app.id];
  const LucideIcon = APP_LUCIDE_ICONS[app.id] ?? Store;

  // ── Connect / Add account ──
  async function handleConnect(overrideBrandId?: string) {
    const brandToUse = overrideBrandId || connectBrandId || primaryBrandId;
    if (!brandToUse) {
      toast.error("No brand configured — please contact support.");
      return;
    }
    setConnecting(true);
    try {
      const returnUri = window.location.href;
      if (app!.provider === "google-calendar") {
        const { authUrl } = await getGoogleCalendarAuthUrl(brandToUse, returnUri);
        window.open(authUrl, "_blank");
      } else {
        const { authUrl } = await getGmailAuthUrl(brandToUse, returnUri);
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

  // ── Disconnect a specific calendar account ──
  async function handleDisconnectAccount(account: CalendarAccountWithBrand) {
    setDisconnectingKey(account.accountKey);
    try {
      await disconnectGoogleCalendarAccount({
        brandId: account.brandId,
        accountKey: account.accountKey,
      });
      refetchAll();
      toast.success(`${account.email} disconnected`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to disconnect",
      );
    } finally {
      setDisconnectingKey(null);
    }
  }

  // ── Disconnect Gmail (per-account) ──
  async function handleDisconnectGmailAccount(acc: GmailAccountWithBrand) {
    const key = `gmail-${acc.brandId}-${acc.accountKey || ""}`;
    setDisconnectingKey(key);
    try {
      await disconnectGmail({ brandId: acc.brandId, accountKey: acc.accountKey });
      refetchAll();
      toast.success(`${acc.email} disconnected`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to disconnect",
      );
    } finally {
      setDisconnectingKey(null);
    }
  }

  // Legacy single-account disconnect fallback
  async function handleDisconnectGmail() {
    if (!connectedBrandId) return;
    setDisconnectingKey("gmail");
    try {
      await disconnectGmail({ brandId: connectedBrandId });
      refetchAll();
      toast.success("Gmail disconnected");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to disconnect",
      );
    } finally {
      setDisconnectingKey(null);
    }
  }

  // ── Refresh calendars for a specific account ──
  async function handleRefreshCalendars(account: CalendarAccountWithBrand) {
    setRefreshingKey(account.accountKey);
    try {
      await refreshGoogleCalendarCalendars({
        brandId: account.brandId,
        accountKey: account.accountKey,
      });
      refetchAll();
      toast.success("Calendars refreshed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to refresh",
      );
    } finally {
      setRefreshingKey(null);
    }
  }

  // ── Toggle individual calendar ──
  async function handleToggleCalendar(
    account: CalendarAccountWithBrand,
    calendarId: string,
    currentlyEnabled: boolean,
  ) {
    const enabledIds = account.calendars
      .filter((c) => (c.id === calendarId ? !currentlyEnabled : c.enabled))
      .map((c) => c.id);
    try {
      await setGoogleCalendarEnabled({
        brandId: account.brandId,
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
          {BrandedIcon ? (
            <div className="w-16 h-16 flex items-center justify-center shrink-0">
              <BrandedIcon size={56} />
            </div>
          ) : (
            <div className={`w-16 h-16 rounded-2xl ${app.iconBg} flex items-center justify-center shrink-0`}>
              <LucideIcon className={`w-8 h-8 ${app.iconColor}`} />
            </div>
          )}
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
            <p className="text-sm text-muted-foreground mt-2">
              {app.provider === "google-calendar" && status.connected
                ? "Connect one or more Google accounts and choose which calendars show up in Meetings."
                : app.description}
            </p>
          </div>
        </div>
      </div>

      {/* Google Calendar — per-account cards */}
      {app.provider === "google-calendar" &&
        status.connected &&
        calAccounts.length > 0 && (
          <div className="mt-5 space-y-4">
            {calAccounts.map((account) => {
              const enabledCount = account.calendars.filter(
                (c) => c.enabled,
              ).length;
              const totalCount = account.calendars.length;
              const isRefreshing = refreshingKey === account.accountKey;
              const isDisconnecting =
                disconnectingKey === account.accountKey;

              return (
                <div
                  key={account.accountKey}
                  className="bg-card border border-border rounded-xl p-5"
                >
                  {/* Account header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate">
                          {account.email}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-full ${brandColor(account.brandId).bg} ${brandColor(account.brandId).text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${brandColor(account.brandId).dot}`} />
                          {account.brandId}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {enabledCount} of {totalCount} calendar
                        {totalCount !== 1 ? "s" : ""} on
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleRefreshCalendars(account)}
                        disabled={isRefreshing}
                        title="Refresh calendars"
                        className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                        />
                      </button>
                      <button
                        onClick={() => handleDisconnectAccount(account)}
                        disabled={isDisconnecting}
                        title="Disconnect account"
                        className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition disabled:opacity-50"
                      >
                        {isDisconnecting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Calendar list */}
                  <div className="space-y-1.5">
                    {account.calendars.map((cal) => (
                      <label
                        key={cal.id}
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 cursor-pointer hover:bg-muted/50 transition"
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
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{
                            backgroundColor:
                              cal.backgroundColor || cal.color || "#888",
                          }}
                        />
                        <span className="text-sm flex-1 truncate">
                          {cal.summary || cal.displayName || cal.id}
                        </span>
                        {cal.primary && (
                          <span className="text-xs text-muted-foreground">
                            (primary)
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Bottom actions — add account under a specific brand */}
            {unconnectedCalBrands.length > 0 && (
              <div className="flex items-center gap-3 flex-wrap">
                {unconnectedCalBrands.length === 1 ? (
                  <button
                    onClick={() => handleConnect(unconnectedCalBrands[0])}
                    disabled={connecting}
                    className="flex items-center gap-2 text-sm font-medium border border-border rounded-lg px-4 py-2.5 hover:bg-muted transition disabled:opacity-50"
                  >
                    {connecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span className="text-lg leading-none">+</span>
                    )}
                    Add Google account ({unconnectedCalBrands[0]})
                  </button>
                ) : (
                  <>
                    <select
                      value={connectBrandId || unconnectedCalBrands[0]}
                      onChange={(e) => setConnectBrandId(e.target.value)}
                      className="text-sm bg-background border border-border rounded-lg px-3 py-2.5"
                    >
                      {unconnectedCalBrands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() =>
                        handleConnect(connectBrandId || unconnectedCalBrands[0])
                      }
                      disabled={connecting}
                      className="flex items-center gap-2 text-sm font-medium border border-border rounded-lg px-4 py-2.5 hover:bg-muted transition disabled:opacity-50"
                    >
                      {connecting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <span className="text-lg leading-none">+</span>
                      )}
                      Add Google account
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

      {/* Gmail connected state — show all accounts across brands */}
      {app.provider === "gmail" && status.connected && gmailAccounts.length > 0 && (
        <div className="mt-5 space-y-4">
          {gmailAccounts.map((acc, idx) => {
            const bc = brandColor(acc.brandId);
            const dKey = `gmail-${acc.brandId}-${acc.accountKey || ""}`;
            const isDisconnecting = disconnectingKey === dKey;
            return (
              <div
                key={`${acc.brandId}-${acc.email}-${idx}`}
                className="bg-card border border-border rounded-xl p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-sm font-semibold truncate">{acc.email}</p>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-full ${bc.bg} ${bc.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${bc.dot}`} />
                      {acc.brandId}
                    </span>
                  </div>
                  <button
                    onClick={() => handleDisconnectGmailAccount(acc)}
                    disabled={isDisconnecting}
                    title="Disconnect Gmail"
                    className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition disabled:opacity-50"
                  >
                    {isDisconnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Add account button — same clean pattern as calendar;
              silently picks the first brand without a Gmail connection */}
          {unconnectedGmailBrands.length > 0 && (
            <div className="flex items-center gap-3 flex-wrap">
              <button
                onClick={() => handleConnect(unconnectedGmailBrands[0])}
                disabled={connecting}
                className="flex items-center gap-2 text-sm font-medium border border-border rounded-lg px-4 py-2.5 hover:bg-muted transition disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span className="text-lg leading-none">+</span>
                )}
                Add Gmail account
              </button>
            </div>
          )}
        </div>
      )}

      {/* Gmail — single account fallback when no multi-account data */}
      {app.provider === "gmail" && status.connected && gmailAccounts.length === 0 && (
        <div className="bg-card border border-border rounded-xl p-5 mt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{status.email}</p>
              <p className="text-xs text-muted-foreground">Connected</p>
            </div>
            <button
              onClick={handleDisconnectGmail}
              disabled={disconnectingKey === "gmail"}
              title="Disconnect Gmail"
              className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition disabled:opacity-50"
            >
              {disconnectingKey === "gmail" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Email Template Editor — Gmail */}
      {app.provider === "gmail" && status.connected && emailTemplatesLoaded && (
        <EmailTemplateEditor
          templates={emailTemplates}
          onSave={async (updated) => {
            const saved = await saveEmailTemplates(updated);
            setEmailTemplates(saved);
          }}
        />
      )}

      {/* Booking Email Mapping — Gmail */}
      {app.provider === "gmail" &&
        status.connected &&
        gmailAccounts.length > 0 &&
        userBrandIds.length > 0 && (
          <BookingEmailSection
            userBrandIds={userBrandIds}
            gmailAccounts={gmailAccounts}
            gmailMappings={gmailMappings}
            savingMapping={savingMapping}
            onMapBrand={async (brandId, mapping) => {
              setSavingMapping(brandId);
              try {
                const updated = await setGmailMapping(brandId, mapping);
                setGmailMappingsState(updated);
                toast.success(
                  mapping
                    ? `Booking email set for ${brandId}`
                    : `Booking email cleared for ${brandId}`,
                );
              } catch (err) {
                toast.error(
                  err instanceof Error ? err.message : "Failed to save mapping",
                );
              } finally {
                setSavingMapping(null);
              }
            }}
          />
        )}

      {/* Brand Designation — per-brand title on public booking page */}
      {app.provider === "gmail" &&
        status.connected &&
        designationsLoaded &&
        userBrandIds.length > 0 && (
          <BrandDesignationSection
            userBrandIds={userBrandIds}
            designations={brandDesignations}
            onSave={async (updated) => {
              const saved = await saveBrandDesignations(updated);
              setBrandDesignations(saved);
            }}
          />
        )}

      {/* Connect button (when not connected) */}
      {!status.connected && !status.loading && (
        <div className="mt-5 flex items-center gap-3 flex-wrap">
          {userBrandIds.length > 1 && (
            <select
              value={connectBrandId || primaryBrandId}
              onChange={(e) => setConnectBrandId(e.target.value)}
              className="text-sm bg-background border border-border rounded-lg px-3 py-2.5"
            >
              {userBrandIds.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => handleConnect()}
            disabled={connecting}
            className="flex items-center gap-2 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 rounded-lg px-5 py-2.5 transition disabled:opacity-50"
          >
            {connecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Link2 className="w-4 h-4" />
            )}
            Connect {app.name}
          </button>
        </div>
      )}

      {/* Booking Calendar Mapping — right after account cards */}
      {app.provider === "google-calendar" &&
        status.connected &&
        calAccounts.length > 0 &&
        userBrandIds.length > 0 && (
          <BookingCalendarSection
            userBrandIds={userBrandIds}
            calendarAccounts={calAccounts}
            calendarMappings={calendarMappings}
            savingMapping={savingMapping}
            onMapBrand={async (brandId, mapping) => {
              setSavingMapping(brandId);
              try {
                const updated = await setCalendarMapping(brandId, mapping);
                setCalendarMappings(updated);
                toast.success(
                  mapping
                    ? `Booking calendar set for ${brandId}`
                    : `Booking calendar cleared for ${brandId}`,
                );
              } catch (err) {
                toast.error(
                  err instanceof Error ? err.message : "Failed to save mapping",
                );
              } finally {
                setSavingMapping(null);
              }
            }}
          />
        )}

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

      {/* CRM cross-link hint */}
      <div className="mt-5 px-1">
        <p className="text-xs text-muted-foreground leading-relaxed">
          💡 This integration is shared with Rabbito CRM. If you&apos;ve already
          connected {app.name} there, it appears connected here automatically —
          and vice versa.
        </p>
      </div>
    </div>
  );
}

// ── Email Template Editor ──────────────────────────────────────────

const TEMPLATE_VARS_HELP = "Variables: {{guestName}}, {{hostName}}, {{meetingName}}, {{date}}, {{time}}, {{duration}}, {{tzCity}}";

const DEFAULT_TEMPLATES: EmailTemplateSettings = {
  confirmationSubject: "",
  hostNotificationSubject: "",
  greeting: "",
  hostGreeting: "",
  accentColor: "#B47A26",
  bgColor: "#FFF7E6",
  footerText: "",
  showRabbitoBranding: true,
};

function EmailTemplateEditor({
  templates,
  onSave,
}: {
  templates: EmailTemplateSettings;
  onSave: (updated: EmailTemplateSettings) => Promise<void>;
}) {
  const [draft, setDraft] = useState<EmailTemplateSettings>({ ...DEFAULT_TEMPLATES, ...templates });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Sync when parent reloads
  useEffect(() => {
    setDraft({ ...DEFAULT_TEMPLATES, ...templates });
    setDirty(false);
  }, [templates]);

  function update(field: keyof EmailTemplateSettings, value: string | boolean) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      // Only send non-empty fields
      const payload: EmailTemplateSettings = {};
      if (draft.confirmationSubject) payload.confirmationSubject = draft.confirmationSubject;
      if (draft.hostNotificationSubject) payload.hostNotificationSubject = draft.hostNotificationSubject;
      if (draft.greeting) payload.greeting = draft.greeting;
      if (draft.hostGreeting) payload.hostGreeting = draft.hostGreeting;
      if (draft.accentColor && draft.accentColor !== "#B47A26") payload.accentColor = draft.accentColor;
      if (draft.bgColor && draft.bgColor !== "#FFF7E6") payload.bgColor = draft.bgColor;
      if (draft.footerText) payload.footerText = draft.footerText;
      if (draft.showRabbitoBranding === false) payload.showRabbitoBranding = false;
      await onSave(payload);
      setDirty(false);
      toast.success("Email template saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setDraft({ ...DEFAULT_TEMPLATES });
    setDirty(true);
  }

  const [open, setOpen] = useState(false);

  return (
    <div className="bg-card border border-border rounded-xl mt-5">
      {/* Collapsed header — always visible */}
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition rounded-xl"
      >
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Email Templates</span>
          {dirty && <span className="w-1.5 h-1.5 rounded-full bg-primary" title="Unsaved changes" />}
        </div>
        <svg
          className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4">
          {/* Subject lines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Guest subject</label>
              <input
                type="text"
                value={draft.confirmationSubject || ""}
                onChange={(e) => update("confirmationSubject", e.target.value)}
                placeholder="Confirmed: {{meetingName}} with {{hostName}} — {{date}}"
                className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Host subject</label>
              <input
                type="text"
                value={draft.hostNotificationSubject || ""}
                onChange={(e) => update("hostNotificationSubject", e.target.value)}
                placeholder="New booking: {{guestName}} — {{date}} at {{time}}"
                className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
          </div>

          {/* Headings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Guest heading</label>
              <input
                type="text"
                value={draft.greeting || ""}
                onChange={(e) => update("greeting", e.target.value)}
                placeholder="You're booked"
                className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Host heading</label>
              <input
                type="text"
                value={draft.hostGreeting || ""}
                onChange={(e) => update("hostGreeting", e.target.value)}
                placeholder="New booking"
                className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
          </div>

          {/* Colors + Footer — compact row */}
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground">Accent</label>
              <input
                type="color"
                value={draft.accentColor || "#B47A26"}
                onChange={(e) => update("accentColor", e.target.value)}
                className="w-7 h-7 rounded border border-border cursor-pointer p-0.5"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted-foreground">Background</label>
              <input
                type="color"
                value={draft.bgColor || "#FFF7E6"}
                onChange={(e) => update("bgColor", e.target.value)}
                className="w-7 h-7 rounded border border-border cursor-pointer p-0.5"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <input
                type="text"
                value={draft.footerText || ""}
                onChange={(e) => update("footerText", e.target.value)}
                placeholder="Footer text"
                className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
          </div>

          {/* Branding toggle + actions */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showRabbitoBranding !== false}
                onChange={(e) => update("showRabbitoBranding", e.target.checked)}
                className="accent-primary w-3.5 h-3.5"
              />
              <span className="text-xs text-muted-foreground">Show &quot;Scheduled with SlotIt&quot;</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={handleReset}
                disabled={saving}
                className="text-xs text-muted-foreground hover:text-foreground transition disabled:opacity-50"
              >
                Reset
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !dirty}
                className="flex items-center gap-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-lg px-3 py-1.5 hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                Save
              </button>
            </div>
          </div>

          <p className="text-[10px] text-muted-foreground/60">{TEMPLATE_VARS_HELP}</p>
        </div>
      )}
    </div>
  );
}

// ── Brand Designation Section ────────────────────────────────────────

function BrandDesignationSection({
  userBrandIds,
  designations,
  onSave,
}: {
  userBrandIds: string[];
  designations: BrandDesignations;
  onSave: (updated: BrandDesignations) => Promise<void>;
}) {
  const [draft, setDraft] = useState<BrandDesignations>({ ...designations });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft({ ...designations });
    setDirty(false);
  }, [designations]);

  function update(brandId: string, value: string) {
    setDraft((prev) => ({ ...prev, [brandId]: value }));
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      // Only send non-empty values
      const payload: BrandDesignations = {};
      for (const [k, v] of Object.entries(draft)) {
        if (v.trim()) payload[k] = v.trim();
      }
      await onSave(payload);
      setDirty(false);
      toast.success("Designations saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-card border border-border rounded-xl p-6 mt-5">
      <h3 className="text-lg font-semibold mb-1">Brand Designation</h3>
      <p className="text-sm text-muted-foreground mb-5">
        Set a title/role shown on the public booking page for each brand (e.g. &quot;Founder&quot;, &quot;Creative Director&quot;).
      </p>

      <div className="space-y-4">
        {userBrandIds.map((brandId) => {
          const bc = brandColor(brandId);
          return (
            <div key={brandId} className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full min-w-[80px] justify-center ${bc.bg} ${bc.text}`}
              >
                <span className={`w-2 h-2 rounded-full ${bc.dot}`} />
                {brandId}
              </span>
              <input
                type="text"
                value={draft[brandId] || ""}
                onChange={(e) => update(brandId, e.target.value)}
                placeholder="e.g. Founder, CEO, Creative Director"
                maxLength={100}
                className="flex-1 text-sm bg-background border border-border rounded-lg px-3 py-2 placeholder:text-muted-foreground/50"
              />
            </div>
          );
        })}
      </div>

      {dirty && (
        <div className="mt-4 pt-4 border-t border-border">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg px-4 py-2 hover:opacity-90 transition disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Save
          </button>
        </div>
      )}
    </div>
  );
}

// ── Booking Email Mapping Section ──────────────────────────────────

interface GmailOption {
  /** Composite key: integrationBrandId or integrationBrandId|accountKey */
  value: string;
  label: string;
  integrationBrandId: string;
  accountKey?: string;
}

function BookingEmailSection({
  userBrandIds,
  gmailAccounts,
  gmailMappings,
  savingMapping,
  onMapBrand,
}: {
  userBrandIds: string[];
  gmailAccounts: GmailAccountWithBrand[];
  gmailMappings: GmailMappings;
  savingMapping: string | null;
  onMapBrand: (brandId: string, mapping: GmailMapping | null) => void;
}) {
  // Build a flat list of all connected Gmail accounts
  const gmailOptions = useMemo<GmailOption[]>(() => {
    const opts: GmailOption[] = [];
    const seen = new Set<string>();
    for (const acc of gmailAccounts) {
      const key = acc.accountKey
        ? `${acc.brandId}|${acc.accountKey}`
        : acc.brandId;
      if (seen.has(key)) continue;
      seen.add(key);
      opts.push({
        value: key,
        label: `${acc.email} (${acc.brandId})`,
        integrationBrandId: acc.brandId,
        accountKey: acc.accountKey,
      });
    }
    return opts;
  }, [gmailAccounts]);

  if (gmailOptions.length === 0) return null;

  function selectedValue(brandId: string): string {
    const m = gmailMappings[brandId];
    if (!m) return "";
    return m.accountKey
      ? `${m.integrationBrandId}|${m.accountKey}`
      : m.integrationBrandId;
  }

  function handleChange(brandId: string, value: string) {
    if (!value) {
      onMapBrand(brandId, null);
      return;
    }
    const opt = gmailOptions.find((o) => o.value === value);
    if (!opt) return;
    const mapping: GmailMapping = {
      integrationBrandId: opt.integrationBrandId,
    };
    if (opt.accountKey) mapping.accountKey = opt.accountKey;
    onMapBrand(brandId, mapping);
  }

  return (
    <div className="bg-card border border-border rounded-xl p-6 mt-5">
      <h3 className="text-lg font-semibold mb-1">Booking Email</h3>
      <p className="text-sm text-muted-foreground mb-5">
        Choose which Gmail account sends booking emails for each brand.
      </p>

      <div className="space-y-4">
        {userBrandIds.map((brandId) => {
          const bc = brandColor(brandId);
          const isSaving = savingMapping === brandId;
          const current = selectedValue(brandId);

          return (
            <div key={brandId} className="flex items-center gap-3">
              {/* Brand badge */}
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full min-w-[80px] justify-center ${bc.bg} ${bc.text}`}
              >
                <span className={`w-2 h-2 rounded-full ${bc.dot}`} />
                {brandId}
              </span>

              {/* Gmail dropdown */}
              <div className="relative flex-1">
                <select
                  value={current}
                  onChange={(e) => handleChange(brandId, e.target.value)}
                  disabled={isSaving}
                  className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 pr-8 appearance-none cursor-pointer hover:border-primary/50 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">Auto (first available)</option>
                  {gmailOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {/* Chevron */}
                <svg
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </div>

              {/* Saving spinner */}
              {isSaving && (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Booking Calendar Mapping Section ────────────────────────────────

interface WritableCalendarOption {
  /** Composite key: integrationBrandId|accountKey|calendarId */
  value: string;
  label: string;
  color?: string;
  integrationBrandId: string;
  accountKey: string;
  calendarId: string;
}

function BookingCalendarSection({
  userBrandIds,
  calendarAccounts,
  calendarMappings,
  savingMapping,
  onMapBrand,
}: {
  userBrandIds: string[];
  calendarAccounts: CalendarAccountWithBrand[];
  calendarMappings: CalendarMappings;
  savingMapping: string | null;
  onMapBrand: (brandId: string, mapping: CalendarMapping | null) => void;
}) {
  // Build a flat list of all writable calendars across all accounts
  const writableOptions = useMemo<WritableCalendarOption[]>(() => {
    const opts: WritableCalendarOption[] = [];
    for (const acc of calendarAccounts) {
      for (const cal of acc.calendars) {
        if (!cal.enabled) continue;
        // Include calendars that are writable (owner/writer) or where accessRole
        // isn't set (treat as writable if enabled — CRM may not return accessRole)
        const role = cal.accessRole;
        if (role && role !== "owner" && role !== "writer") continue;
        const label = cal.primary
          ? `${acc.email} (primary)`
          : `${cal.summary || cal.displayName || cal.id} · ${acc.email}`;
        opts.push({
          value: `${acc.brandId}|${acc.accountKey}|${cal.id}`,
          label,
          color: cal.backgroundColor || cal.color,
          integrationBrandId: acc.brandId,
          accountKey: acc.accountKey,
          calendarId: cal.id,
        });
      }
    }
    return opts;
  }, [calendarAccounts]);

  if (writableOptions.length === 0) return null;

  function selectedValue(brandId: string): string {
    const m = calendarMappings[brandId];
    if (!m) return "";
    return `${m.integrationBrandId}|${m.accountKey}|${m.calendarId}`;
  }

  function handleChange(brandId: string, value: string) {
    if (!value) {
      onMapBrand(brandId, null);
      return;
    }
    const opt = writableOptions.find((o) => o.value === value);
    if (!opt) return;
    onMapBrand(brandId, {
      integrationBrandId: opt.integrationBrandId,
      accountKey: opt.accountKey,
      calendarId: opt.calendarId,
    });
  }

  return (
    <div className="bg-card border border-border rounded-xl p-6 mt-5">
      <h3 className="text-lg font-semibold mb-1">Booking Calendar</h3>
      <p className="text-sm text-muted-foreground mb-5">
        Choose which calendar new bookings go to for each brand.
      </p>

      <div className="space-y-4">
        {userBrandIds.map((brandId) => {
          const bc = brandColor(brandId);
          const isSaving = savingMapping === brandId;
          const current = selectedValue(brandId);

          return (
            <div key={brandId} className="flex items-center gap-3">
              {/* Brand badge */}
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full min-w-[80px] justify-center ${bc.bg} ${bc.text}`}
              >
                <span className={`w-2 h-2 rounded-full ${bc.dot}`} />
                {brandId}
              </span>

              {/* Calendar dropdown */}
              <div className="relative flex-1">
                <select
                  value={current}
                  onChange={(e) => handleChange(brandId, e.target.value)}
                  disabled={isSaving}
                  className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 pr-8 appearance-none cursor-pointer hover:border-primary/50 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">Auto (first available)</option>
                  {writableOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {/* Chevron */}
                <svg
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </div>

              {/* Saving spinner */}
              {isSaving && (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
