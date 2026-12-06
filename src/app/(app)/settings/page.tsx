"use client";

import { useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  doc,
  updateDoc,
  Timestamp,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
import { app } from "@/lib/firebase";
import { Loader2, Camera, Copy, ExternalLink, Star } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityRule } from "@/lib/types";

const storage = getStorage(app);

const RESERVED_ROUTES = new Set([
  "calendar", "events", "settings", "availability", "billing",
  "overview", "login", "signup", "pricing", "api", "admin",
]);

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
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function SettingsPage() {
  const { profile, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(profile?.displayName || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [username, setUsername] = useState(profile?.username || "");
  const [timezone, setTimezone] = useState(profile?.timezone || "");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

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
      toast.success("Avatar updated");
    } catch {
      toast.error("Failed to upload avatar");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function checkUsernameAvailable(value: string): Promise<boolean> {
    const slug = value.toLowerCase().trim();
    if (!slug) return false;
    if (slug.length < 3) { setUsernameError("Username must be at least 3 characters"); return false; }
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug) && slug.length > 1) {
      setUsernameError("Only lowercase letters, numbers, and hyphens"); return false;
    }
    if (RESERVED_ROUTES.has(slug)) { setUsernameError("This username is reserved"); return false; }
    // Same as current — no change needed
    if (slug === profile?.username) { setUsernameError(null); return true; }
    setCheckingUsername(true);
    try {
      const snap = await getDocs(query(collection(db, "users"), where("username", "==", slug)));
      if (!snap.empty) { setUsernameError("Username already taken"); return false; }
      setUsernameError(null);
      return true;
    } catch {
      setUsernameError("Could not verify username"); return false;
    } finally {
      setCheckingUsername(false);
    }
  }

  async function handleSave() {
    if (!profile) return;
    const slug = username.toLowerCase().trim();
    if (slug !== profile.username) {
      const available = await checkUsernameAvailable(slug);
      if (!available) return;
    }
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", profile.uid), {
        displayName,
        bio: bio.trim() || null,
        username: slug || profile.username,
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

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-3xl font-bold">Settings</h2>
        <p className="text-muted-foreground mt-1">
          Manage your profile and preferences
        </p>
      </div>

      {/* Profile Card */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-4">
        {/* Avatar + Name row */}
        <div className="flex items-start gap-4">
          <div className="relative group shrink-0">
            {profile?.avatarUrl ? (
              <Image
                src={profile.avatarUrl}
                alt={profile.displayName || "Avatar"}
                width={56}
                height={56}
                className="w-14 h-14 rounded-full object-cover border-2 border-border"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xl font-bold border-2 border-border">
                {profile?.displayName?.[0]?.toUpperCase() || "?"}
              </div>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
            >
              {uploadingAvatar ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <Camera className="w-4 h-4 text-white" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Bio */}
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Short intro for your booking page"
            rows={2}
            maxLength={500}
            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
          />
          <p className="text-xs text-muted-foreground">
            {bio.length}/500
          </p>
        </div>

        {/* 2-col grid: Email + Username */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Email
            </label>
            <input
              type="email"
              value={profile?.email || ""}
              disabled
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-muted-foreground cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Username
            </label>
            <div className={`flex items-center bg-background border rounded-lg overflow-hidden ${
              usernameError ? "border-red-500" : "border-border"
            }`}>
              <span className="text-muted-foreground text-xs pl-3 select-none whitespace-nowrap">
                slotitnow.com/
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                  setUsername(v);
                  setUsernameError(null);
                }}
                className="flex-1 bg-transparent py-2 pr-3 text-sm text-foreground min-w-0 focus:outline-none"
                placeholder="your-username"
              />
              {checkingUsername && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground mr-2 shrink-0" />
              )}
            </div>
            {usernameError && (
              <p className="text-xs text-red-500 mt-1">{usernameError}</p>
            )}
          </div>
        </div>

        {/* Timezone */}
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Timezone
          </label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save
        </button>
      </div>

      {/* Availability Hours */}
      <div className="bg-card border border-border rounded-xl p-5 mt-5">
        <h3 className="text-base font-semibold mb-0.5">Availability</h3>
        <p className="text-xs text-muted-foreground mb-3">
          Hours you&apos;re available for bookings
        </p>

        {loadingAvailability ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="border border-border rounded-lg divide-y divide-border">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center gap-3 px-3 sm:px-4 py-2.5"
              >
                <button
                  onClick={() =>
                    updateAvailability.mutate({
                      ruleId: rule.id,
                      field: "enabled",
                      value: !rule.enabled,
                    })
                  }
                  className={`w-9 h-5 rounded-full relative transition shrink-0 ${
                    rule.enabled ? "bg-primary" : "bg-muted"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                      rule.enabled ? "translate-x-4" : "translate-x-0.5"
                    }`}
                  />
                </button>

                <span
                  className={`w-20 text-sm shrink-0 ${
                    rule.enabled
                      ? "text-foreground font-medium"
                      : "text-muted-foreground"
                  }`}
                >
                  {DAY_NAMES[rule.dayOfWeek].slice(0, 3)}
                </span>

                {rule.enabled ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={rule.startTime}
                      onChange={(e) =>
                        updateAvailability.mutate({
                          ruleId: rule.id,
                          field: "startTime",
                          value: e.target.value,
                        })
                      }
                      className="bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {formatTime12(t)}
                        </option>
                      ))}
                    </select>
                    <span className="text-muted-foreground text-xs">–</span>
                    <select
                      value={rule.endTime}
                      onChange={(e) =>
                        updateAvailability.mutate({
                          ruleId: rule.id,
                          field: "endTime",
                          value: e.target.value,
                        })
                      }
                      className="bg-background border border-border rounded px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {formatTime12(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">Off</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connected Accounts */}
      {profile?.brands && profile.brands.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5 mt-5">
          <h3 className="text-base font-semibold mb-0.5">Connected Accounts</h3>
          <p className="text-xs text-muted-foreground mb-3">
            Each account has its own booking page
          </p>
          <div className="space-y-1.5">
            {profile.brands.map((brandId) => {
              const bookingUrl = `slotitnow.com/${brandId}`;
              return (
                <div
                  key={brandId}
                  className="bg-background border border-border rounded-lg px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                      {brandId[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-tight">{brandId}</p>
                      <code className="text-[11px] text-accent truncate block">
                        {bookingUrl}
                      </code>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {brandId === profile.brandId ? (
                      <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full mr-1">
                        Primary
                      </span>
                    ) : (
                      <button
                        onClick={async () => {
                          if (!profile) return;
                          try {
                            await updateDoc(doc(db, "users", profile.uid), {
                              brandId: brandId,
                              updatedAt: Timestamp.now(),
                            });
                            await refreshProfile();
                            toast.success(`${brandId} is now your primary account`);
                          } catch {
                            toast.error("Failed to update primary account");
                          }
                        }}
                        className="p-1 hover:bg-accent/20 rounded transition"
                        title="Set as primary"
                      >
                        <Star className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(`https://${bookingUrl}`);
                        toast.success(`Copied ${brandId} link`);
                      }}
                      className="p-1 hover:bg-accent/20 rounded transition"
                      title="Copy link"
                    >
                      <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                    <a
                      href={`/${brandId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-accent/20 rounded transition"
                      title="Open"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
