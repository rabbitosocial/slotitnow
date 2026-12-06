"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import {
  Calendar,
  Clock,
  Users,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { Booking, EventType } from "@/lib/types";

export default function DashboardPage() {
  const { profile } = useAuth();

  // Fetch upcoming bookings
  const { data: upcomingBookings = [] } = useQuery({
    queryKey: ["bookings", "upcoming", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const now = Timestamp.now();
      const q = query(
        collection(db, "bookings"),
        where("hostUid", "==", profile!.uid),
        where("status", "==", "confirmed"),
        where("startTime", ">=", now),
        orderBy("startTime", "asc"),
        limit(5)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking);
    },
  });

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

  function formatDate(ts: Timestamp) {
    const d = ts.toDate();
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  function formatTime(ts: Timestamp) {
    const d = ts.toDate();
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold">
          Welcome back
          {profile?.displayName ? `, ${profile.displayName.split(" ")[0]}` : ""}
        </h2>
        <p className="text-muted-foreground mt-1">
          Here&apos;s what&apos;s coming up
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Calendar className="w-4 h-4 text-primary" />
            </div>
            <span className="text-sm text-muted-foreground">
              Upcoming Bookings
            </span>
          </div>
          <p className="text-2xl font-bold">{upcomingBookings.length}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-accent/10">
              <Sparkles className="w-4 h-4 text-accent" />
            </div>
            <span className="text-sm text-muted-foreground">
              Active Event Types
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
        {/* Upcoming Bookings */}
        <div className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Upcoming Bookings</h3>
            <Link
              href="/dashboard/calendar"
              className="text-sm text-accent hover:underline flex items-center gap-1"
            >
              View calendar <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {upcomingBookings.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">
                No upcoming bookings yet
              </p>
              <p className="text-muted-foreground text-xs mt-1">
                Share your booking link to get started
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingBookings.map((booking) => (
                <div
                  key={booking.id}
                  className="flex items-center gap-4 p-3 rounded-lg bg-background border border-border"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">
                      {booking.guestName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(booking.startTime)} at{" "}
                      {formatTime(booking.startTime)}
                    </p>
                  </div>
                  <span className="text-xs bg-green-500/10 text-green-500 px-2 py-1 rounded-full">
                    Confirmed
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
              href="/dashboard/events"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-accent transition"
            >
              <Sparkles className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-sm">Create Event Type</p>
                <p className="text-xs text-muted-foreground">
                  Set up a new meeting type for people to book
                </p>
              </div>
            </Link>
            <Link
              href="/dashboard/availability"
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
              href="/dashboard/settings"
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
