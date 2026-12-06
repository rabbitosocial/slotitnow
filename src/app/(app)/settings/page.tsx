"use client";

import { useState, useRef } from "react";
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
} from "firebase/storage";
import { app } from "@/lib/firebase";
import { Loader2, Camera, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AvailabilityRule } from "@/lib/types";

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
  const [timezone, setTimezone] = useState(profile?.timezone || "");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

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

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-3xl font-bold">Settings</h2>
        <p className="text-muted-foreground mt-1">
          Manage your profile and preferences
        </p>
      </div>

      <div className="bg-card border border-border rounded-xl p-6 space-y-5">
        {/* Avatar */}
        <div>
          <label className="block text-sm font-medium mb-3">
            Profile Photo
          </label>
          <div className="flex items-center gap-4">
            <div className="relative group">
              {profile?.avatarUrl ? (
                <Image
                  src={profile.avatarUrl}
                  alt={profile.displayName || "Avatar"}
                  width={72}
                  height={72}
                  className="w-18 h-18 rounded-full object-cover border-2 border-border"
                />
              ) : (
                <div className="w-18 h-18 rounded-full bg-primary/20 flex items-center justify-center text-primary text-2xl font-bold border-2 border-border">
                  {profile?.displayName?.[0]?.toUpperCase() || "?"}
                </div>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
              >
                {uploadingAvatar ? (
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                ) : (
                  <Camera className="w-5 h-5 text-white" />
                )}
              </button>
            </div>
            <div>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="text-sm text-primary hover:underline disabled:opacity-50"
              >
                {uploadingAvatar ? "Uploading…" : "Upload photo"}
              </button>
              <p className="text-xs text-muted-foreground mt-0.5">
                JPG, PNG, or GIF. Max 5MB.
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
        </div>

        {/* Display Name */}
        <div>
          <label className="block text-sm font-medium mb-1.5">
            Display Name
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        {/* Bio */}
        <div>
          <label className="block text-sm font-medium mb-1.5">
            Bio / Intro
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="A short intro that appears on your public booking page"
            rows={3}
            maxLength={500}
            className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
          />
          <p className="text-xs text-muted-foreground mt-1">
            {bio.length}/500 — shown on your public booking page
          </p>
        </div>

        {/* Email */}
        <div>
          <label className="block text-sm font-medium mb-1.5">Email</label>
          <input
            type="email"
            value={profile?.email || ""}
            disabled
            className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-muted-foreground cursor-not-allowed"
          />
        </div>

        {/* Username */}
        <div>
          <label className="block text-sm font-medium mb-1.5">Username</label>
          <div className="flex items-center bg-background border border-border rounded-lg overflow-hidden">
            <span className="text-muted-foreground text-sm pl-4 select-none">
              slotitnow.com/
            </span>
            <input
              type="text"
              value={profile?.username || ""}
              disabled
              className="flex-1 bg-transparent py-2.5 pr-4 text-muted-foreground cursor-not-allowed"
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Username cannot be changed after signup
          </p>
        </div>

        {/* Timezone */}
        <div>
          <label className="block text-sm font-medium mb-1.5">Timezone</label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-5 py-2.5 rounded-lg font-medium transition flex items-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>
        </div>
      </div>

      {/* Availability Hours */}
      <div className="bg-card border border-border rounded-xl p-6 mt-6">
        <h3 className="text-lg font-semibold mb-1">Availability</h3>
        <p className="text-sm text-muted-foreground mb-4">
          Set the hours you&apos;re available for bookings
        </p>

        {loadingAvailability ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="border border-border rounded-lg divide-y divide-border">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center gap-4 px-4 sm:px-6 py-4"
              >
                {/* Toggle */}
                <button
                  onClick={() =>
                    updateAvailability.mutate({
                      ruleId: rule.id,
                      field: "enabled",
                      value: !rule.enabled,
                    })
                  }
                  className={`w-10 h-6 rounded-full relative transition shrink-0 ${
                    rule.enabled ? "bg-primary" : "bg-muted"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                      rule.enabled ? "translate-x-4.5" : "translate-x-0.5"
                    }`}
                  />
                </button>

                {/* Day Name */}
                <span
                  className={`w-28 font-medium text-sm shrink-0 ${
                    rule.enabled ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {DAY_NAMES[rule.dayOfWeek]}
                </span>

                {rule.enabled ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={rule.startTime}
                      onChange={(e) =>
                        updateAvailability.mutate({
                          ruleId: rule.id,
                          field: "startTime",
                          value: e.target.value,
                        })
                      }
                      className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {formatTime12(t)}
                        </option>
                      ))}
                    </select>
                    <span className="text-muted-foreground text-sm">to</span>
                    <select
                      value={rule.endTime}
                      onChange={(e) =>
                        updateAvailability.mutate({
                          ruleId: rule.id,
                          field: "endTime",
                          value: e.target.value,
                        })
                      }
                      className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                      {TIME_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {formatTime12(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    Unavailable
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connected Accounts */}
      {profile?.brands && profile.brands.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-6 mt-6">
          <h3 className="text-lg font-semibold mb-1">Connected Accounts</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Each account has its own booking page. Bookings go to that account&apos;s calendar.
          </p>
          <div className="space-y-2">
            {profile.brands.map((brandId) => {
              const bookingUrl = `slotitnow.com/${brandId}`;
              return (
                <div
                  key={brandId}
                  className="bg-background border border-border rounded-lg px-4 py-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary text-sm font-bold">
                        {brandId[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{brandId}</p>
                        <p className="text-xs text-muted-foreground">
                          {brandId === profile.brandId
                            ? "Primary"
                            : "Connected"}
                        </p>
                      </div>
                    </div>
                    {brandId === profile.brandId && (
                      <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                  {/* Booking URL */}
                  <div className="flex items-center gap-2 mt-2 ml-11">
                    <code className="text-xs text-accent truncate flex-1">
                      {bookingUrl}
                    </code>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `https://${bookingUrl}`
                        );
                        toast.success(`Copied ${brandId} booking link`);
                      }}
                      className="p-1 hover:bg-accent/20 rounded transition"
                      title="Copy booking link"
                    >
                      <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                    <a
                      href={`/${brandId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-accent/20 rounded transition"
                      title="Open booking page"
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
