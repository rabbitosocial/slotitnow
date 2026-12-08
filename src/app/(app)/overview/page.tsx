"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Calendar,
  Clock,
  Sparkles,
  ArrowRight,
  Users,
  Video,
  Phone,
  MapPin,
  CalendarDays,
  MoreHorizontal,
  Copy,
  XCircle,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import type { Booking, EventType } from "@/lib/types";
import { listMeetings, type Meeting } from "@/lib/api/meetings";
import { getGoogleCalendarStatus } from "@/lib/api/google-calendar";

const EmailSignature = dynamic(() => import("@/components/EmailSignature"), {
  ssr: false,
  loading: () => (
    <div className="bg-card border border-border rounded-xl p-6 animate-pulse">
      <div className="h-6 w-40 bg-muted rounded mb-4" />
      <div className="h-32 bg-muted rounded" />
    </div>
  ),
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type UnifiedSource = "slotit" | "calendar";

interface UnifiedEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  source: UnifiedSource;
  /** SlotIt booking guest name */
  guestName?: string;
  /** SlotIt booking guest email */
  guestEmail?: string;
  /** Duration in minutes */
  duration: number;
  /** Location type */
  locationType?: string;
  /** Join URL for video meetings */
  joinUrl?: string;
  /** Event type / booking page name */
  eventTypeName?: string;
  /** Original booking for actions */
  booking?: Booking;
  /** Original CRM meeting */
  meeting?: Meeting;
  /** Status */
  status: string;
}

interface DayGroup {
  dateKey: string; // "2026-12-16"
  label: string; // "Wednesday, Dec 16"
  events: UnifiedEvent[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SHOW_LIMIT = 8;

function minutesUntil(date: Date, now: Date): number {
  return Math.round((date.getTime() - now.getTime()) / 60000);
}

function countdownLabel(date: Date, now: Date): string | null {
  const mins = minutesUntil(date, now);
  if (mins < 0) return "Now";
  if (mins < 1) return "Starting now";
  if (mins < 60) return `in ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `in ${hours}h ${mins % 60 > 0 ? `${mins % 60}m` : ""}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Tomorrow";
  if (days <= 7) return `in ${days} days`;
  return null;
}

function formatTimeRange(start: Date, end: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  const startStr = fmt(start);
  const endStr = fmt(end);
  // Collapse am/pm if both are the same period
  const startPeriod = startStr.slice(-2);
  const endPeriod = endStr.slice(-2);
  if (startPeriod === endPeriod) {
    return `${startStr.slice(0, -3)} – ${endStr}`;
  }
  return `${startStr} – ${endStr}`;
}

function groupByDay(events: UnifiedEvent[]): DayGroup[] {
  const map = new Map<string, UnifiedEvent[]>();
  for (const ev of events) {
    const key = ev.start.toISOString().slice(0, 10);
    const arr = map.get(key) || [];
    arr.push(ev);
    map.set(key, arr);
  }
  const groups: DayGroup[] = [];
  for (const [dateKey, evts] of map) {
    const d = new Date(dateKey + "T12:00:00"); // noon to avoid tz shifts
    groups.push({
      dateKey,
      label: d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      }),
      events: evts.sort((a, b) => a.start.getTime() - b.start.getTime()),
    });
  }
  return groups.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

function detectOverlaps(events: UnifiedEvent[]): Set<string> {
  const overlaps = new Set<string>();
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      if (events[i].end > events[j].start && events[i].start < events[j].end) {
        overlaps.add(events[i].id);
        overlaps.add(events[j].id);
      }
    }
  }
  return overlaps;
}

function locationIcon(type?: string) {
  switch (type) {
    case "google_meet":
    case "zoom":
    case "microsoft_teams":
      return <Video className="w-3 h-3" />;
    case "phone":
      return <Phone className="w-3 h-3" />;
    case "in_person":
      return <MapPin className="w-3 h-3" />;
    default:
      return null;
  }
}

function locationLabel(type?: string): string {
  switch (type) {
    case "google_meet":
      return "Google Meet";
    case "zoom":
      return "Zoom";
    case "microsoft_teams":
      return "Teams";
    case "phone":
      return "Phone";
    case "in_person":
      return "In person";
    case "custom":
      return "Custom";
    default:
      return "";
  }
}

// ---------------------------------------------------------------------------
// Action Menu
// ---------------------------------------------------------------------------

function ActionMenu({
  event,
  onClose,
}: {
  event: UnifiedEvent;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  async function handleCancelBooking() {
    const booking = event.booking;
    if (!booking) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          cancelToken: booking.cancelToken,
        }),
      });
      if (!res.ok) throw new Error("Cancel failed");
      toast.success("Booking cancelled");
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      await queryClient.invalidateQueries({ queryKey: ["meetings"] });
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Failed to cancel booking");
    } finally {
      setCancelling(false);
      setConfirmCancel(false);
    }
  }

  return (
    <div
      ref={ref}
      className="absolute right-0 top-full mt-1 z-50 bg-popover border border-border rounded-lg shadow-lg py-1 min-w-[160px]"
    >
      {event.joinUrl && (
        <a
          href={event.joinUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted transition"
          onClick={onClose}
        >
          <Video className="w-3.5 h-3.5" />
          Join meeting
        </a>
      )}
      {event.source === "slotit" && event.booking && (
        <>
          <button
            className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted transition w-full text-left"
            onClick={() => {
              const link = `${window.location.origin}/booking/${event.booking?.id}?token=${event.booking?.cancelToken}`;
              navigator.clipboard.writeText(link);
              toast.success("Link copied");
              onClose();
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy reschedule link
          </button>
          {confirmCancel ? (
            <div className="px-3 py-2 space-y-2 border-t border-border">
              <p className="text-xs text-destructive font-medium">Cancel this booking?</p>
              <div className="flex gap-1.5">
                <button
                  onClick={() => void handleCancelBooking()}
                  disabled={cancelling}
                  className="flex-1 text-xs py-1.5 rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90 transition disabled:opacity-50"
                >
                  {cancelling ? "Cancelling…" : "Yes, cancel"}
                </button>
                <button
                  onClick={() => setConfirmCancel(false)}
                  disabled={cancelling}
                  className="flex-1 text-xs py-1.5 rounded-md border border-border hover:bg-muted transition"
                >
                  Keep
                </button>
              </div>
            </div>
          ) : (
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive hover:bg-muted transition w-full text-left"
              onClick={() => setConfirmCancel(true)}
            >
              <XCircle className="w-3.5 h-3.5" />
              Cancel booking
            </button>
          )}
        </>
      )}
      {event.source === "calendar" && event.meeting?.externalId && (
        <a
          href={`https://calendar.google.com/calendar/event?eid=${event.meeting.externalId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted transition"
          onClick={onClose}
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open in Google Calendar
        </a>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Event Row
// ---------------------------------------------------------------------------

function EventRow({
  event,
  isFirst,
  now,
  hasOverlap,
  showSource,
}: {
  event: UnifiedEvent;
  isFirst: boolean;
  now: Date;
  hasOverlap: boolean;
  showSource: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const mins = minutesUntil(event.start, now);
  const isJoinable = event.joinUrl && mins <= 10 && mins >= -60;
  const countdown = isFirst ? countdownLabel(event.start, now) : null;

  return (
    <div
      className={`group relative flex items-center gap-3 px-3 py-2 rounded-lg transition ${
        isFirst
          ? "bg-primary/5 border border-primary/20"
          : "hover:bg-muted/50"
      }`}
    >
      {/* Time column */}
      <div className="w-[110px] shrink-0 text-xs tabular-nums">
        <span className={isFirst ? "text-foreground font-medium" : "text-muted-foreground"}>
          {formatTimeRange(event.start, event.end)}
        </span>
      </div>

      {/* Title + meta */}
      <div className="flex-1 min-w-0 flex items-center gap-2">
        {/* Source badge */}
        {showSource && (
          <span
            className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded ${
              event.source === "slotit"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {event.source === "slotit" ? (
              "Booked"
            ) : (
              <>
                <CalendarDays className="w-2.5 h-2.5" />
                Cal
              </>
            )}
          </span>
        )}

        {/* Title */}
        <span
          className={`truncate text-sm ${
            isFirst ? "font-medium text-foreground" : "text-foreground"
          }`}
          title={event.title}
        >
          {event.source === "slotit" && event.guestName
            ? event.guestName
            : event.title}
        </span>

        {/* Duration + location meta */}
        <span className="hidden sm:inline-flex items-center gap-1.5 shrink-0 text-xs text-muted-foreground">
          <span>{event.duration}m</span>
          {event.locationType && (
            <>
              <span className="text-border">·</span>
              {locationIcon(event.locationType)}
              <span>{locationLabel(event.locationType)}</span>
            </>
          )}
        </span>

        {/* Overlap warning */}
        {hasOverlap && (
          <span
            className="shrink-0 text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-destructive/10 text-destructive"
            title="This event overlaps with another"
          >
            Overlap
          </span>
        )}
      </div>

      {/* Countdown (first row only) */}
      {countdown && (
        <span className="hidden sm:inline shrink-0 text-xs font-medium text-primary">
          {countdown}
        </span>
      )}

      {/* Join button */}
      {isJoinable && (
        <a
          href={event.joinUrl!}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition"
        >
          <Video className="w-3 h-3" />
          Join
        </a>
      )}

      {/* Action menu trigger */}
      <div className="relative shrink-0">
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="p-1 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-muted transition"
        >
          <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
        </button>
        {menuOpen && (
          <ActionMenu event={event} onClose={() => setMenuOpen(false)} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview Page
// ---------------------------------------------------------------------------

export default function DashboardPage() {
  const { profile, getToken } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [showAll, setShowAll] = useState(false);

  // Tick every minute for countdown
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const brandIds = useMemo(
    () =>
      profile?.brands?.length
        ? profile.brands
        : profile?.brandId
          ? [profile.brandId]
          : [],
    [profile?.brands, profile?.brandId],
  );

  // ---------------------------------------------------------------------------
  // Data queries
  // ---------------------------------------------------------------------------

  // SlotIt bookings via API
  const { data: upcomingBookings = [] } = useQuery({
    queryKey: ["bookings", "upcoming", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const token = getToken();
      const params = new URLSearchParams({
        from: new Date().toISOString(),
        status: "confirmed",
      });
      const res = await fetch(`/api/meetings/bookings?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch bookings");
      const data = await res.json();
      return (data.bookings || []).map((b: Record<string, unknown>) => ({
        ...b,
        startTime: { toDate: () => new Date(b.startTime as string) },
        endTime: { toDate: () => new Date(b.endTime as string) },
      })) as Booking[];
    },
  });

  // CRM meetings (Google Calendar synced)
  const { data: crmMeetings = [] } = useQuery({
    queryKey: ["meetings", "overview", brandIds],
    enabled: brandIds.length > 0,
    queryFn: async () => {
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 30); // next 30 days
      const results = await Promise.all(
        brandIds.map(async (brandId) => {
          try {
            // Skip brands with no connected Google Calendar accounts
            const status = await getGoogleCalendarStatus(brandId);
            if (!status.accounts || status.accounts.length === 0) {
              return { brandId, data: [] as Meeting[] };
            }
            const res = await listMeetings({
              brandId,
              from: from.toISOString(),
              to: to.toISOString(),
              status: "scheduled",
              limit: 50,
              direction: "asc",
            });
            return { brandId, data: res.data ?? [] };
          } catch {
            return { brandId, data: [] as Meeting[] };
          }
        }),
      );
      // Deduplicate across brands by externalId (same Google event synced
      // under multiple brands). Keep first occurrence.
      const seen = new Set<string>();
      return results.flatMap((r) => r.data).filter((m) => {
        if (!m.externalId) return true;
        if (seen.has(m.externalId)) return false;
        seen.add(m.externalId);
        return true;
      });
    },
  });

  // Event types (for count card) via API
  const { data: eventTypes = [] } = useQuery({
    queryKey: ["eventTypes", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const token = getToken();
      const res = await fetch("/api/meetings/event-types", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch event types");
      const data = await res.json();
      return (data.eventTypes as EventType[]).filter((et) => et.active);
    },
  });

  // ---------------------------------------------------------------------------
  // Merge into unified event list
  // ---------------------------------------------------------------------------

  const allEvents = useMemo(() => {
    const events: UnifiedEvent[] = [];

    // SlotIt bookings
    for (const b of upcomingBookings) {
      const start = b.startTime.toDate();
      const end = b.endTime.toDate();
      events.push({
        id: `slotit-${b.id}`,
        title: b.guestName || b.guestEmail || "Booking",
        start,
        end,
        source: "slotit",
        guestName: b.guestName,
        guestEmail: b.guestEmail,
        duration: Math.round((end.getTime() - start.getTime()) / 60000),
        locationType: b.meetLink ? "google_meet" : undefined,
        joinUrl: b.meetLink || undefined,
        booking: b,
        status: b.status,
      });
    }

    // CRM meetings
    const bookingGoogleIds = new Set(
      upcomingBookings.filter((b) => b.googleEventId).map((b) => b.googleEventId),
    );
    for (const m of crmMeetings) {
      // Deduplicate
      if (bookingGoogleIds.has(m.meetingId) || bookingGoogleIds.has(m.externalId)) {
        continue;
      }

      const rawStart = m.startTime;
      const rawEnd = m.endTime;
      const start =
        typeof rawStart === "string"
          ? new Date(rawStart)
          : rawStart &&
              typeof rawStart === "object" &&
              "_seconds" in (rawStart as Record<string, unknown>)
            ? new Date(
                (rawStart as unknown as { _seconds: number })._seconds * 1000,
              )
            : new Date(rawStart as string);
      const end = rawEnd
        ? typeof rawEnd === "string"
          ? new Date(rawEnd)
          : rawEnd &&
              typeof rawEnd === "object" &&
              "_seconds" in (rawEnd as Record<string, unknown>)
            ? new Date(
                (rawEnd as unknown as { _seconds: number })._seconds * 1000,
              )
            : new Date(rawEnd as string)
        : new Date(start.getTime() + 30 * 60000);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;
      // Skip past events
      if (end < now) continue;

      const joinUrl =
        m.meetLink ||
        m.location?.joinUrl ||
        undefined;

      events.push({
        id: `crm-${m.meetingId}`,
        title: m.title || m.guestName || "Meeting",
        start,
        end,
        source: "calendar",
        guestName: m.guestName || undefined,
        guestEmail: m.guestEmail || undefined,
        duration: Math.round((end.getTime() - start.getTime()) / 60000),
        locationType: m.location?.type || (m.meetLink ? "google_meet" : undefined),
        joinUrl,
        eventTypeName: m.eventTypeName || undefined,
        meeting: m,
        status: m.status === "canceled" ? "cancelled" : "confirmed",
      });
    }

    // Sort by start time
    events.sort((a, b) => a.start.getTime() - b.start.getTime());
    return events;
  }, [upcomingBookings, crmMeetings, now]);

  // Do we have mixed sources? Only show source badge if both types present
  const hasMixedSources = useMemo(() => {
    const sources = new Set(allEvents.map((e) => e.source));
    return sources.size > 1;
  }, [allEvents]);

  // Overlap detection
  const overlappingIds = useMemo(() => detectOverlaps(allEvents), [allEvents]);

  // Visible events (capped unless "show all")
  const totalCount = allEvents.length;
  const visibleEvents = showAll ? allEvents : allEvents.slice(0, SHOW_LIMIT);
  const dayGroups = groupByDay(visibleEvents);

  // Track which is the absolute first event for highlight
  const firstEventId = allEvents.length > 0 ? allEvents[0].id : null;

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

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
          <p className="text-2xl font-bold capitalize">
            {profile?.plan || "Free"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Schedule */}
        <div className="bg-card border border-border rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">
              Upcoming
              {totalCount > 0 && (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  {totalCount} event{totalCount !== 1 ? "s" : ""}
                </span>
              )}
            </h3>
            <Link
              href="/calendar"
              className="text-sm text-primary hover:underline flex items-center gap-1"
            >
              View calendar <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {totalCount === 0 ? (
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
            <div className="space-y-4">
              {dayGroups.map((group) => (
                <div key={group.dateKey}>
                  {/* Day header */}
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 px-3">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.events.map((ev) => (
                      <EventRow
                        key={ev.id}
                        event={ev}
                        isFirst={ev.id === firstEventId}
                        now={now}
                        hasOverlap={overlappingIds.has(ev.id)}
                        showSource={hasMixedSources}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {/* Show more / less */}
              {totalCount > SHOW_LIMIT && (
                <button
                  onClick={() => setShowAll(!showAll)}
                  className="w-full text-center text-sm text-primary hover:underline py-1.5"
                >
                  {showAll
                    ? "Show less"
                    : `See all ${totalCount} events`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <Link
              href="/events"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-primary transition"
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
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-primary transition"
            >
              <Clock className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-sm">Set Availability</p>
                <p className="text-xs text-muted-foreground">
                  Configure your available hours
                </p>
              </div>
            </Link>
            <Link
              href="/settings"
              className="flex items-center gap-3 p-3 rounded-lg bg-background border border-border hover:border-primary transition"
            >
              <Users className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-sm">Edit Profile</p>
                <p className="text-xs text-muted-foreground">
                  Update your name, timezone, and username
                </p>
              </div>
            </Link>
          </div>

          {/* Email Signature */}
          <div className="mt-5 pt-5 border-t border-border">
            <EmailSignature />
          </div>
        </div>
      </div>
    </div>
  );
}
