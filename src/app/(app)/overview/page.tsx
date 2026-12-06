"use client";

import { useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import {
  collection,
  query,
  where,
  getDocs,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import { listMeetings, type Meeting } from "@/lib/api/meetings";
import {
  Calendar,
  Clock,
  Users,
  ArrowRight,
  Sparkles,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import type { EventType } from "@/lib/types";

export default function DashboardPage() {
  const { profile } = useAuth();

  const brandIds = profile?.brands?.length
    ? profile.brands
    : profile?.brandId
      ? [profile.brandId]
      : [];

  // Fetch upcoming CRM meetings across all brands
  const { data: crmMeetings = [], isLoading: loadingMeetings } = useQuery({
    queryKey: ["meetings", "upcoming", brandIds],
    enabled: brandIds.length > 0,
    queryFn: async () => {
      const now = new Date();
      const twoWeeks = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      const results = await Promise.all(
        brandIds.map(async (brandId) => {
          try {
            const response = await listMeetings({
              brandId,
              from: now.toISOString(),
              to: twoWeeks.toISOString(),
              limit: 50,
            });
            return (response.data ?? []).map((m) => ({ ...m, brandId }));
          } catch {
            return [] as (Meeting & { brandId: string })[];
          }
        })
      );
      return results.flat();
    },
  });

  // Sort and deduplicate upcoming meetings
  const upcomingMeetings = useMemo(() => {
    return [...crmMeetings]
      .filter((m) => m.status !== "canceled")
      .sort((a, b) => {
        const aTime = new Date(a.startTime as string).getTime();
        const bTime = new Date(b.startTime as string).getTime();
        return aTime - bTime;
      })
      .slice(0, 8);
  }, [crmMeetings]);

  // Fetch event types
  const { data: eventTypes = [] } = useQuery({
    queryKey: ["eventTypes", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const q = query(
        collection(db, "users", profile!.uid, "eventTypes"),
        where("active", "==", true)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as EventType);
    },
  });

  function formatMeetingDate(raw: unknown) {
    const d = typeof raw === "string" ? new Date(raw) : new Date();
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  function formatMeetingTime(raw: unknown) {
    const d = typeof raw === "string" ? new Date(raw) : new Date();
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return (
    <div>
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Calendar className="w-4 h-4 text-primary" />
            </div>
            <span className="text-sm text-muted-foreground">
              Upcoming Meetings
            </span>
          </div>
          <p className="text-2xl font-bold">
            {loadingMeetings ? <Loader2 className="w-5 h-5 animate-spin" /> : upcomingMeetings.length}
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-accent/10">
              <Sparkles className="w-4 h-4 text-accent" />
            </div>
            <span className="text-sm text-muted-foreground">
              Active Meeting Types
            </span>
          </div>
          <p className="text-2xl font-bold">{eventTypes.length}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-green-500/10">
              <Clock className="w-4 h-4 text-green-500" />
            </div>
            <span className="text-sm text-muted-foreground">Your Plan</span>
          </div>
          <p className="text-2xl font-bold capitalize">{profile?.plan || "Free"}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Meetings */}
        <div className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Upcoming Meetings</h3>
            <Link
              href="/calendar"
              className="text-sm text-accent hover:underline flex items-center gap-1"
            >
              View calendar <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {loadingMeetings ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : upcomingMeetings.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">
                No upcoming meetings
              </p>
              <p className="text-muted-foreground text-xs mt-1">
                Share your booking link to get started
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingMeetings.map((meeting) => (
                <div
                  key={meeting.meetingId}
                  className="flex items-center gap-4 p-3 rounded-lg bg-background border border-border"
                >
                  <div
                    className="w-1 h-10 rounded-full shrink-0"
                    style={{ backgroundColor: meeting.calendarColor || "#4CAF50" }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">
                      {meeting.title || meeting.guestName || "Meeting"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatMeetingDate(meeting.startTime)} at{" "}
                      {formatMeetingTime(meeting.startTime)}
                    </p>
                  </div>
                  <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">
                    {(meeting as Meeting & { brandId: string }).brandId}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <Link
              href="/events"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-accent transition"
            >
              <Sparkles className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-sm">Create Meeting Type</p>
                <p className="text-xs text-muted-foreground">
                  Set up a new meeting type for people to book
                </p>
              </div>
            </Link>
            <Link
              href="/availability"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-accent transition"
            >
              <Clock className="w-5 h-5 text-accent" />
              <div>
                <p className="font-medium text-sm">Set Availability</p>
                <p className="text-xs text-muted-foreground">
                  Configure your available hours
                </p>
              </div>
            </Link>
            <Link
              href="/settings"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-accent transition"
            >
              <Users className="w-5 h-5 text-green-500" />
              <div>
                <p className="font-medium text-sm">Edit Profile</p>
                <p className="text-xs text-muted-foreground">
                  Update your name, timezone, and username
                </p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
