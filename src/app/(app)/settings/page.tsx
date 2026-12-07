"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  doc,
  updateDoc,
  Timestamp,
  collection,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { app } from "@/lib/firebase";
import {
  Loader2,
  Copy,
  ExternalLink,
  Plus,
  MoreHorizontal,
  CheckCircle2,
  ExternalLink as PreviewIcon,
  ShieldCheck,
  Calendar,
  Mail,
  Unplug,
  Link2,
} from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityRule, EventType } from "@/lib/types";
import { getGoogleCalendarAuthUrl, getGoogleCalendarStatus, disconnectGoogleCalendarAccount } from "@/lib/api/google-calendar";
import { getGmailAuthUrl, getGmailStatus, disconnectGmail } from "@/lib/api/gmail";
import type { GoogleCalendarStatus } from "@/lib/api/google-calendar";
import type { GmailStatus } from "@/lib/api/gmail";

const storage = getStorage(app);

const TIMEZONES = [
  "America/Toronto",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Vancouver",
  "America/Edmonton",
  "America/Winnipeg",
  "America/Halifax",
  "America/St_Johns",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

function tzLabel(tz: string) {
  try {
    const now = new Date();
    const short = now
      .toLocaleString("en-US", { timeZone: tz, timeZoneName: "short" })
      .split(" ")
      .pop() || "";
    const offset = now
      .toLocaleString("en-US", { timeZone: tz, timeZoneName: "longOffset" })
      .split("GMT")
      .pop() || "";
    return `${tz.replace(/_/g, " ")} (${short}, UTC${offset})`;
  } catch {
    return tz.replace(/_/g, " ");
  }
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 30) {
    TIME_OPTIONS.push(
      `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`
    );
  }
}

function formatTime12(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function formatTime24(t: string) {
  return t;
}

/* ─── Toggle switch component ─── */
function Toggle({
  on,
  onChange,
  color = "gold",
}: {
  on: boolean;
  onChange: () => void;
  color?: "gold" | "green";
}) {
  const bg = on
    ? color === "green"
      ? "bg-green-500"
      : "bg-primary"
    : "bg-muted";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${bg}`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-1 ${
          on ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const { profile, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(profile?.displayName || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [timezone, setTimezone] = useState(profile?.timezone || "");
  const [timeFormat, setTimeFormat] = useState<"12" | "24">("12");
  const [nowMode, setNowMode] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Track unsaved changes
  const hasChanges =
    displayName !== (profile?.displayName || "") ||
    bio !== (profile?.bio || "") ||
    timezone !== (profile?.timezone || "");

  // Sync state when profile loads/changes
  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || "");
      setBio(profile.bio || "");
      setTimezone(profile.timezone || "");
    }
  }, [profile]);

  // Availability data
  const { data: rules = [], isLoading: loadingAvailability } = useQuery({
    queryKey: ["availability", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const snap = await getDocs(
        collection(db, "users", profile!.uid, "availability")
      );
      const items = snap.docs.map((d) => d.data() as AvailabilityRule);
      return items.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    },
  });

  // Event types — used to show count per booking page (#9)
  const { data: eventTypes = [] } = useQuery({
    queryKey: ["eventTypes", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const snap = await getDocs(
        collection(db, "users", profile!.uid, "eventTypes")
      );
      return snap.docs.map((d) => d.data() as EventType);
    },
  });

  // Brand ID for integration queries
  const primaryBrandId = profile?.brandId || profile?.brands?.[0] || "";

  // Google Calendar integration status
  const { data: calStatus, isLoading: loadingCal, refetch: refetchCal } = useQuery({
    queryKey: ["gcal-status", primaryBrandId],
    enabled: !!primaryBrandId,
    queryFn: () => getGoogleCalendarStatus(primaryBrandId),
    staleTime: 60_000,
  });

  // Gmail integration status
  const { data: gmailStatus, isLoading: loadingGmail, refetch: refetchGmail } = useQuery({
    queryKey: ["gmail-status", primaryBrandId],
    enabled: !!primaryBrandId,
    queryFn: () => getGmailStatus(primaryBrandId),
    staleTime: 60_000,
  });

  const [connectingCal, setConnectingCal] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [disconnectingCal, setDisconnectingCal] = useState(false);
  const [disconnectingGmail, setDisconnectingGmail] = useState(false);

  const calConnected = (calStatus?.accounts?.length ?? 0) > 0;
  const calEmail = calStatus?.accounts?.[0]?.email || "";
  const gmailConnected = gmailStatus?.connected === true;
  const gmailEmail = gmailStatus?.email || "";

  // Listen for OAuth callback tab closing and refetch
  const handleOAuthReturn = useCallback(() => {
    refetchCal();
    refetchGmail();
  }, [refetchCal, refetchGmail]);

  useEffect(() => {
    window.addEventListener("focus", handleOAuthReturn);
    return () => window.removeEventListener("focus", handleOAuthReturn);
  }, [handleOAuthReturn]);

  async function handleConnectCalendar() {
    if (!primaryBrandId) return;
    setConnectingCal(true);
    try {
      const { authUrl } = await getGoogleCalendarAuthUrl(primaryBrandId);
      window.open(authUrl, "_blank");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to connect Google Calendar");
    } finally {
      setConnectingCal(false);
    }
  }

  async function handleDisconnectCalendar() {
    if (!primaryBrandId || !calStatus?.accounts?.[0]) return;
    setDisconnectingCal(true);
    try {
      await disconnectGoogleCalendarAccount({ brandId: primaryBrandId, accountKey: calStatus.accounts[0].accountKey });
      await refetchCal();
      toast.success("Google Calendar disconnected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect");
    } finally {
      setDisconnectingCal(false);
    }
  }

  async function handleConnectGmail() {
    if (!primaryBrandId) return;
    setConnectingGmail(true);
    try {
      const { authUrl } = await getGmailAuthUrl(primaryBrandId);
      window.open(authUrl, "_blank");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to connect Gmail");
    } finally {
      setConnectingGmail(false);
    }
  }

  async function handleDisconnectGmail() {
    if (!primaryBrandId) return;
    setDisconnectingGmail(true);
    try {
      await disconnectGmail({ brandId: primaryBrandId });
      await refetchGmail();
      toast.success("Gmail disconnected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disconnect");
    } finally {
      setDisconnectingGmail(false);
    }
  }

  const updateAvailability = useMutation({
    mutationFn: async ({
      ruleId,
      field,
      value,
    }: {
      ruleId: string;
      field: string;
      value: string | boolean;
    }) => {
      if (!profile) return;
      await updateDoc(
        doc(db, "users", profile.uid, "availability", ruleId),
        { [field]: value }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast.success("Availability updated");
    },
    onError: () => toast.error("Failed to update availability"),
  });

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const storageRef = ref(storage, `avatars/${profile.uid}.${ext}`);
      await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(storageRef);

      await updateDoc(doc(db, "users", profile.uid), {
        avatarUrl: downloadURL,
        updatedAt: Timestamp.now(),
      });
      await refreshProfile();
      toast.success("Photo updated");
    } catch {
      toast.error("Failed to upload photo");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveAvatar() {
    if (!profile?.avatarUrl) return;
    try {
      const url = new URL(profile.avatarUrl);
      const path = decodeURIComponent(
        url.pathname.split("/o/")[1]?.split("?")[0] || ""
      );
      if (path) {
        try {
          await deleteObject(ref(storage, path));
        } catch {
          /* ignore */
        }
      }
      await updateDoc(doc(db, "users", profile.uid), {
        avatarUrl: null,
        updatedAt: Timestamp.now(),
      });
      await refreshProfile();
      toast.success("Photo removed");
    } catch {
      toast.error("Failed to remove photo");
    }
  }

  async function handleSave() {
    if (!profile) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", profile.uid), {
        displayName,
        bio: bio.trim() || null,
        timezone,
        updatedAt: Timestamp.now(),
      });
      await refreshProfile();
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  function handleDiscard() {
    if (!profile) return;
    setDisplayName(profile.displayName || "");
    setBio(profile.bio || "");
    setTimezone(profile.timezone || "");
  }

  const bookingSlug = profile?.brandId || profile?.username || "";
  const formatFn = timeFormat === "12" ? formatTime12 : formatTime24;
  const activeEventCount = eventTypes.filter((et) => et.active).length;

  return (
    <div className="max-w-4xl mx-auto pb-20">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="text-3xl font-bold">Settings</h2>
          <p className="text-muted-foreground mt-1">
            Your profile, hours and booking pages.
          </p>
        </div>
        <a
          href={`/${bookingSlug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 border border-border rounded-lg px-4 py-2 text-sm font-medium hover:bg-muted transition shrink-0"
        >
          Preview booking page
          <PreviewIcon className="w-4 h-4" />
        </a>
      </div>

      {/* ── PROFILE ── */}
      <div className="bg-card border border-border rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0">
            <h3 className="text-lg font-semibold">Profile</h3>
            <p className="text-xs text-muted-foreground mt-1">
              What guests see at the top of your booking page.
            </p>
          </div>

          <div className="flex-1 space-y-5">
            {/* Avatar row — #4: hint under buttons */}
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                {profile?.avatarUrl ? (
                  <Image
                    src={profile.avatarUrl}
                    alt={profile.displayName || "Avatar"}
                    width={64}
                    height={64}
                    className="w-16 h-16 rounded-full object-cover border-2 border-border"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center text-primary text-2xl font-bold border-2 border-border">
                    {profile?.displayName?.[0]?.toUpperCase() || "?"}
                  </div>
                )}
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="border border-border rounded-lg px-4 py-2 text-sm font-medium hover:bg-muted transition flex items-center gap-2"
                  >
                    {uploadingAvatar && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    Upload photo
                  </button>
                  {profile?.avatarUrl && (
                    <button
                      onClick={() => void handleRemoveAvatar()}
                      className="text-sm text-muted-foreground hover:text-foreground transition"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Square image, at least 256 px. JPG or PNG.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            {/* Bio — #8: 2 rows instead of 3 */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-muted-foreground">
                  Bio
                </label>
                <span className="text-xs text-muted-foreground">
                  {bio.length} / 500
                </span>
              </div>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="A line about you or what people book you for."
                rows={2}
                maxLength={500}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
              />
              <p className="text-xs text-muted-foreground mt-1">
                A line about you or what people book you for.
              </p>
            </div>

            {/* Booking link */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Booking link
              </label>
              <div className="flex items-center bg-background border border-border rounded-lg overflow-hidden">
                <span className="text-muted-foreground text-sm pl-4 select-none whitespace-nowrap border-r border-border pr-3 py-2.5">
                  slotitnow.com/
                </span>
                <span className="flex-1 py-2.5 px-3 text-sm text-foreground">
                  {bookingSlug}
                </span>
                <span className="flex items-center gap-1 text-xs text-green-500 pr-4 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Available
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Changing this breaks links you have already shared.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── ACCOUNT ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0">
            <h3 className="text-lg font-semibold">Account</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Sign in email and how times are shown.
            </p>
          </div>

          <div className="flex-1 space-y-5">
            {/* Email — #6: verified uses amber instead of green */}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Email
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="email"
                  value={profile?.email || ""}
                  disabled
                  className="flex-1 bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-muted-foreground cursor-not-allowed"
                />
                <button className="border border-border rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-muted transition shrink-0">
                  Change
                </button>
              </div>
              <p className="flex items-center gap-1 text-xs text-primary mt-1.5">
                <ShieldCheck className="w-3 h-3" />
                Verified
              </p>
            </div>

            {/* Timezone + Time format */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Time zone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tzLabel(tz)}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground mt-1">
                  Detected from your browser.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Time format
                </label>
                <div className="flex border border-border rounded-lg overflow-hidden">
                  <button
                    onClick={() => setTimeFormat("12")}
                    className={`px-4 py-2.5 text-sm font-medium transition ${
                      timeFormat === "12"
                        ? "bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    1:30 pm
                  </button>
                  <button
                    onClick={() => setTimeFormat("24")}
                    className={`px-4 py-2.5 text-sm font-medium transition border-l border-border ${
                      timeFormat === "24"
                        ? "bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    13:30
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── AVAILABILITY ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0">
            <h3 className="text-lg font-semibold">Availability</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Weekly hours guests can book. Busy times on your calendar are
              always blocked.
            </p>
          </div>

          <div className="flex-1 space-y-5">
            {/* Now mode — #2: green switch */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0" />
                <div>
                  <p className="text-sm font-medium">Now mode</p>
                  <p className="text-xs text-muted-foreground">
                    Show &quot;Available now&quot; when you&apos;re free inside
                    these hours.
                  </p>
                </div>
              </div>
              <Toggle on={nowMode} onChange={() => setNowMode(!nowMode)} color="green" />
            </div>

            {/* Day rows — #1: proper switches, #5: no inner border box, #7: tooltip on + */}
            {loadingAvailability ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="divide-y divide-border">
                {[1, 2, 3, 4, 5, 6, 0].map((dayIndex) => {
                  const rule = rules.find((r) => r.dayOfWeek === dayIndex);
                  const enabled = rule?.enabled ?? false;
                  const ruleId = rule?.id ?? `day-${dayIndex}`;
                  return (
                    <div
                      key={dayIndex}
                      className="flex items-center gap-4 py-4"
                    >
                      <Toggle
                        on={enabled}
                        onChange={() =>
                          rule &&
                          updateAvailability.mutate({
                            ruleId,
                            field: "enabled",
                            value: !enabled,
                          })
                        }
                      />

                      <span
                        className={`w-28 text-sm shrink-0 ${
                          enabled
                            ? "text-foreground font-medium"
                            : "text-muted-foreground"
                        }`}
                      >
                        {DAY_NAMES[dayIndex]}
                      </span>

                      {enabled && rule ? (
                        <div className="flex items-center gap-3 flex-1">
                          <select
                            value={rule.startTime}
                            onChange={(e) =>
                              updateAvailability.mutate({
                                ruleId,
                                field: "startTime",
                                value: e.target.value,
                              })
                            }
                            className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            {TIME_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {formatFn(t)}
                              </option>
                            ))}
                          </select>
                          <span className="text-muted-foreground text-sm">
                            to
                          </span>
                          <select
                            value={rule.endTime}
                            onChange={(e) =>
                              updateAvailability.mutate({
                                ruleId,
                                field: "endTime",
                                value: e.target.value,
                              })
                            }
                            className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                          >
                            {TIME_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {formatFn(t)}
                              </option>
                            ))}
                          </select>
                          <button
                            className="p-1.5 hover:bg-muted rounded-lg transition shrink-0"
                            title="Add another time range"
                            aria-label="Add another time range"
                          >
                            <Plus className="w-4 h-4 text-muted-foreground" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          Unavailable
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── CONNECTED APPS ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0">
            <h3 className="text-lg font-semibold">Connected apps</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Connect your calendar and email to create events with video links and send confirmations automatically.
            </p>
          </div>

          <div className="flex-1 space-y-4">
            {/* Google Calendar */}
            <div className="bg-background border border-border rounded-lg px-4 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Google Calendar</p>
                  {loadingCal ? (
                    <p className="text-xs text-muted-foreground">Checking…</p>
                  ) : calConnected ? (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Connected · {calEmail}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Not connected — events won&apos;t appear on your calendar
                    </p>
                  )}
                </div>
              </div>
              <div className="shrink-0">
                {calConnected ? (
                  <button
                    onClick={() => void handleDisconnectCalendar()}
                    disabled={disconnectingCal}
                    className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-lg px-3 py-1.5 transition disabled:opacity-50"
                  >
                    {disconnectingCal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unplug className="w-3.5 h-3.5" />}
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={() => void handleConnectCalendar()}
                    disabled={connectingCal || loadingCal}
                    className="flex items-center gap-1.5 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 rounded-lg px-4 py-1.5 transition disabled:opacity-50"
                  >
                    {connectingCal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                    Connect
                  </button>
                )}
              </div>
            </div>

            {/* Gmail */}
            <div className="bg-background border border-border rounded-lg px-4 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-red-500" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Gmail</p>
                  {loadingGmail ? (
                    <p className="text-xs text-muted-foreground">Checking…</p>
                  ) : gmailConnected ? (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Connected{gmailEmail ? ` · ${gmailEmail}` : ""}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Not connected — booking confirmations won&apos;t be emailed
                    </p>
                  )}
                </div>
              </div>
              <div className="shrink-0">
                {gmailConnected ? (
                  <button
                    onClick={() => void handleDisconnectGmail()}
                    disabled={disconnectingGmail}
                    className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-lg px-3 py-1.5 transition disabled:opacity-50"
                  >
                    {disconnectingGmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unplug className="w-3.5 h-3.5" />}
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={() => void handleConnectGmail()}
                    disabled={connectingGmail || loadingGmail}
                    className="flex items-center gap-1.5 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 rounded-lg px-4 py-1.5 transition disabled:opacity-50"
                  >
                    {connectingGmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                    Connect
                  </button>
                )}
              </div>
            </div>

            {/* Help text when neither is connected */}
            {!calConnected && !gmailConnected && !loadingCal && !loadingGmail && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                When a guest books a time, SlotIt creates a Google Calendar event with a Meet link and emails the confirmation — but only if you connect your accounts above.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── BOOKING PAGES ── */}
      {profile?.brands && profile.brands.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-6 mt-5">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
            <div className="sm:w-48 shrink-0">
              <h3 className="text-lg font-semibold">Booking pages</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Separate pages for each business or brand, each with its own
                link.
              </p>
              <button className="mt-3 border border-border rounded-lg px-4 py-2 text-sm font-medium hover:bg-muted transition">
                Add booking page
              </button>
            </div>

            <div className="flex-1 space-y-2">
              {[...profile.brands]
                .sort((a, b) =>
                  a === profile.brandId ? -1 : b === profile.brandId ? 1 : 0
                )
                .map((brandId) => {
                  const isDefault = brandId === profile.brandId;
                  return (
                    <div
                      key={brandId}
                      className="bg-background border border-border rounded-lg px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-primary text-sm font-bold shrink-0">
                          {brandId[0].toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold capitalize">
                              {brandId}
                            </p>
                            {isDefault && (
                              <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded-full font-medium">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            slotitnow.com/{brandId}
                            {" · "}
                            {activeEventCount} meeting type
                            {activeEventCount !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(
                              `https://slotitnow.com/${brandId}`
                            );
                            toast.success("Link copied");
                          }}
                          className="flex items-center gap-1.5 border border-border rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-muted transition"
                        >
                          <Copy className="w-3 h-3" />
                          Copy link
                        </button>
                        <a
                          href={`/${brandId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 hover:bg-muted rounded-lg transition"
                          title="Open booking page"
                        >
                          <ExternalLink className="w-4 h-4 text-muted-foreground" />
                        </a>
                        <button
                          className="p-1.5 hover:bg-muted rounded-lg transition"
                          title="More options"
                        >
                          <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ── STICKY SAVE BAR ── */}
      {hasChanges && (
        <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
          <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary" />
              <span className="text-sm text-muted-foreground">
                You have unsaved changes
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleDiscard}
                className="text-sm text-muted-foreground hover:text-foreground transition"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
