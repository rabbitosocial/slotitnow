"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
  type SlotInfo,
  type ToolbarProps,
} from "react-big-calendar";
import {
  format,
  parse,
  startOfWeek,
  getDay,
  startOfDay,
  addDays,
  addMonths,
  subDays,
  subMonths,
  startOfMonth,
} from "date-fns";
import { enUS } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import Image from "next/image";
import type { Booking } from "@/lib/types";
import {
  getGoogleCalendarAuthUrl,
  getGoogleCalendarStatus,
  refreshGoogleCalendarCalendars,
  syncGoogleCalendar,
} from "@/lib/api/google-calendar";
import { listMeetings, type Meeting } from "@/lib/api/meetings";
import {
  EventEditorModal,
  type EditableEvent,
} from "@/components/meetings/EventEditorModal";
import { toast } from "sonner";
import { useUserBrands } from "@/lib/hooks/use-brand";
import { DayAgenda } from "./day-agenda";
import { RangeAgenda } from "./range-agenda";
import type { EventChip } from "./agenda-parts";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

// Use EditableEvent as the calendar event type (compatible with react-big-calendar)
type CalendarEvent = EditableEvent;

/** Stable key identifying which calendar an event belongs to. */
function calendarKeyOf(event: CalendarEvent): string {
  if (event.source === "slotit") return "slotit";
  return event.calendarId || event.calendarName || "unknown";
}

export default function CalendarPage() {
  const { profile, getToken } = useAuth();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.MONTH);

  // Event editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStart, setEditorStart] = useState<Date | null>(null);
  const [editorEnd, setEditorEnd] = useState<Date | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null,
  );
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Calendar legend filter — hidden calendar keys
  const [hiddenCalendars, setHiddenCalendars] = useState<Set<string>>(
    new Set(),
  );

  // All brand IDs the user has access to (source of truth: usersblogs collection)
  const { brands: userBlogs } = useUserBrands();
  const brandIds = useMemo(() => {
    const set = new Set<string>();
    if (profile?.brandId) set.add(profile.brandId);
    for (const blog of userBlogs) {
      if (blog.slug) set.add(blog.slug);
    }
    return Array.from(set);
  }, [profile?.brandId, userBlogs]);

  // 1) Fetch SlotIt bookings via API
  const { data: firestoreBookings = [] } = useQuery({
    queryKey: [
      "bookings",
      "calendar",
      profile?.uid,
      date.getFullYear(),
      date.getMonth(),
    ],
    enabled: !!profile?.uid,
    retry: false,
    queryFn: async () => {
      const token = getToken();
      const from = new Date(date.getFullYear(), date.getMonth() - 1, 1);
      const to = new Date(date.getFullYear(), date.getMonth() + 2, 0);
      const params = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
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

  // 2) Fetch CRM meetings across all brands — keep brandId association
  const { data: brandMeetings = [], isLoading: loadingMeetings } = useQuery({
    queryKey: [
      "meetings",
      "calendar",
      brandIds,
      date.getFullYear(),
      date.getMonth(),
    ],
    enabled: brandIds.length > 0,
    queryFn: async () => {
      // Visible grid range for the month view (Sunday-start)
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const gridStart = new Date(monthStart);
      gridStart.setDate(1 - monthStart.getDay());
      gridStart.setHours(0, 0, 0, 0);

      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);
      const gridEnd = new Date(monthEnd);
      gridEnd.setDate(monthEnd.getDate() + (6 - monthEnd.getDay()));
      gridEnd.setHours(23, 59, 59, 999);

      const results = await Promise.all(
        brandIds.map(async (brandId) => {
          try {
            // Skip brands with no connected Google Calendar accounts
            const status = await getGoogleCalendarStatus(brandId);
            if (!status.accounts || status.accounts.length === 0) {
              return { brandId, meetings: [] as Meeting[] };
            }
            const res = await listMeetings({
              brandId,
              from: gridStart.toISOString(),
              to: gridEnd.toISOString(),
              limit: 2000,
              direction: "asc",
              orderBy: "startTime",
            });
            return { brandId, meetings: res.data ?? [] };
          } catch (err) {
            console.error(`[Calendar] CRM error for ${brandId}:`, err);
            return { brandId, meetings: [] as Meeting[] };
          }
        }),
      );

      return results;
    },
  });

  const isLoading = loadingMeetings;

  // ---------------------------------------------------------------------------
  // Merge both sources into calendar events (before legend filtering)
  // ---------------------------------------------------------------------------
  const allEvents: CalendarEvent[] = useMemo(() => {
    // SlotIt bookings from Firestore
    const slotitEvents: CalendarEvent[] = firestoreBookings.map((b) => ({
      id: b.id,
      title: b.guestName || b.guestEmail || "Booking",
      start: b.startTime.toDate(),
      end: b.endTime.toDate(),
      status: b.status,
      guestEmail: b.guestEmail || "",
      source: "slotit" as const,
    }));

    // CRM meetings (Google Calendar etc.) — now with brandId
    const crmEvents: CalendarEvent[] = [];
    for (const { brandId, meetings } of brandMeetings) {
      for (const m of meetings) {
        const rawStart = m.startTime;
        const rawEnd = m.endTime;
        const startDate =
          typeof rawStart === "string"
            ? new Date(rawStart)
            : rawStart &&
                typeof rawStart === "object" &&
                "_seconds" in (rawStart as Record<string, unknown>)
              ? new Date(
                  (rawStart as unknown as { _seconds: number })._seconds *
                    1000,
                )
              : new Date(rawStart as string);
        const endDate = rawEnd
          ? typeof rawEnd === "string"
            ? new Date(rawEnd)
            : rawEnd &&
                typeof rawEnd === "object" &&
                "_seconds" in (rawEnd as Record<string, unknown>)
              ? new Date(
                  (rawEnd as unknown as { _seconds: number })._seconds *
                    1000,
                )
              : new Date(rawEnd as string)
          : new Date(startDate.getTime() + 30 * 60_000);

        if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
          console.warn(
            "[Calendar] Skipping meeting with invalid date:",
            m.meetingId,
            rawStart,
            rawEnd,
          );
          continue;
        }

        crmEvents.push({
          id: m.meetingId,
          title: m.title || m.guestName || "Meeting",
          start: startDate,
          end: endDate,
          status: m.status === "canceled" ? "cancelled" : "confirmed",
          guestEmail: m.guestEmail || "",
          calendarColor: m.calendarColor,
          source: "crm" as const,
          // Extra fields for editing
          brandId,
          accountKey: m.accountKey,
          accountEmail: m.accountEmail,
          calendarId: m.calendarId,
          calendarName: m.calendarName,
          externalId: m.externalId,
          location: m.location,
          meetLink: m.meetLink,
          timezone: m.timezone,
          recurringEventId: m.recurringEventId,
        });
      }
    }

    // Deduplicate: if a CRM meeting has a matching googleEventId in a booking, prefer CRM
    const googleEventIds = new Set(
      firestoreBookings
        .filter((b) => b.googleEventId)
        .map((b) => b.googleEventId),
    );
    const dedupedCrm = crmEvents.filter(
      (e) => !googleEventIds.has(e.id),
    );

    // Deduplicate across brands: same Google account may be connected to
    // multiple brands, producing identical events. Prefer the user's own
    // brand so edits route through a brand with active accounts.
    const primaryBrand = profile?.brandId;
    const sortedCrm = primaryBrand
      ? [...dedupedCrm].sort((a, b) => {
          const aOwn = a.brandId === primaryBrand ? 0 : 1;
          const bOwn = b.brandId === primaryBrand ? 0 : 1;
          return aOwn - bOwn;
        })
      : dedupedCrm;
    const seenExternal = new Set<string>();
    const crossBrandDeduped = sortedCrm.filter((e) => {
      if (!e.externalId) return true; // slotit / no external id — keep
      if (seenExternal.has(e.externalId)) return false;
      seenExternal.add(e.externalId);
      return true;
    });

    // Hide cancelled / canceled events
    const all = [...slotitEvents, ...crossBrandDeduped];
    return all.filter(
      (e) => e.status !== "cancelled" && e.status !== "canceled",
    );
  }, [firestoreBookings, brandMeetings]);

  // ---------------------------------------------------------------------------
  // Calendar legend — unique calendars derived from events
  // ---------------------------------------------------------------------------
  const calendarLegend = useMemo(() => {
    const map = new Map<
      string,
      { name: string; color: string; count: number }
    >();

    for (const ev of allEvents) {
      const key = calendarKeyOf(ev);
      const existing = map.get(key);
      if (existing) {
        existing.count++;
      } else {
        map.set(key, {
          name:
            ev.source === "slotit"
              ? "SlotIt"
              : ev.calendarName || ev.accountEmail || "Calendar",
          color:
            ev.source === "slotit"
              ? "#E39C43"
              : ev.calendarColor || "#4285f4",
          count: 1,
        });
      }
    }

    // Sort by event count descending so the busiest calendars appear first
    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.count - a.count);
  }, [allEvents]);

  // ---------------------------------------------------------------------------
  // Filtered events (respecting legend toggles)
  // ---------------------------------------------------------------------------
  const events: CalendarEvent[] = useMemo(() => {
    if (hiddenCalendars.size === 0) return allEvents;
    return allEvents.filter(
      (e) => !hiddenCalendars.has(calendarKeyOf(e)),
    );
  }, [allEvents, hiddenCalendars]);

  const toggleCalendar = useCallback((key: string) => {
    setHiddenCalendars((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // ---------------------------------------------------------------------------
  // Event style — calendar-colored (matches CRM)
  // ---------------------------------------------------------------------------
  // Today at midnight — used to dim past events & days
  const today = useMemo(() => startOfDay(new Date()), []);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => {
      let bg: string;
      if (event.status === "cancelled") bg = "#F44336";
      else if (event.status === "rescheduled") bg = "#FF9800";
      else if (event.calendarColor) bg = event.calendarColor;
      else if (event.source === "slotit") bg = "#E39C43";
      else bg = "#4285f4"; // Google blue default

      const isPast = event.end < today;

      return {
        style: {
          backgroundColor: bg,
          color: "#fff",
          borderRadius: "4px",
          border:
            event.source === "slotit" ? "2px solid #E39C43" : "none",
          fontSize: "0.8rem",
          cursor: "pointer",
          opacity: isPast ? 0.3 : 1,
          textDecoration: isPast ? "line-through" : "none",
        },
      };
    },
    [today],
  );

  // Dim past day cells so upcoming days stand out
  const dayPropGetter = useCallback(
    (d: Date) => {
      if (d < today) {
        return {
          style: {
            backgroundColor: "rgba(0,0,0,0.25)",
          },
        };
      }
      return {};
    },
    [today],
  );

  const handleNavigate = useCallback(
    (newDate: Date) => setDate(newDate),
    [],
  );
  const handleView = useCallback((newView: View) => setView(newView), []);

  // Click on a slot → create new event
  const handleSelectSlot = useCallback((slotInfo: SlotInfo) => {
    setSelectedEvent(null);
    setEditorStart(slotInfo.start);
    setEditorEnd(slotInfo.end);
    setEditorOpen(true);
  }, []);

  // Click on an event → view / edit
  const handleSelectEvent = useCallback((event: CalendarEvent) => {
    setSelectedEvent(event);
    setEditorStart(null);
    setEditorEnd(null);
    setEditorOpen(true);
  }, []);

  // Open new event modal (FAB)
  function openNewEvent() {
    setSelectedEvent(null);
    setEditorStart(null);
    setEditorEnd(null);
    setEditorOpen(true);
  }

  // Close editor
  function closeEditor() {
    setEditorOpen(false);
    setSelectedEvent(null);
  }

  // Google Calendar OAuth connect
  async function handleConnectCalendar() {
    if (!profile?.brandId) {
      toast.error("Brand ID not set. Please sign out and sign back in.");
      return;
    }
    setConnectingCalendar(true);
    try {
      const { authUrl } = await getGoogleCalendarAuthUrl(profile.brandId);
      window.open(authUrl, "_blank");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't start Google Calendar connection",
      );
    } finally {
      setConnectingCalendar(false);
    }
  }

  // Refresh calendar lists from Google (discover new / removed calendars)
  async function handleRefreshCalendars() {
    setRefreshing(true);
    try {
      for (const brandId of brandIds) {
        const status = await getGoogleCalendarStatus(brandId);
        if (!status.accounts) continue;
        for (const acc of status.accounts) {
          await refreshGoogleCalendarCalendars({ brandId, accountKey: acc.accountKey }).catch(() => null);
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["meetings", "calendar"] });
      toast.success("Calendar lists refreshed");
    } catch {
      toast.error("Failed to refresh calendar lists");
    } finally {
      setRefreshing(false);
    }
  }

  // Sync all connected Google Calendars
  async function handleSyncCalendars() {
    setSyncing(true);
    try {
      const syncs = brandIds.map((brandId) =>
        syncGoogleCalendar({ brandId }).catch(() => null),
      );
      await Promise.all(syncs);
      await queryClient.invalidateQueries({
        queryKey: ["meetings", "calendar"],
      });
      toast.success("Calendars synced");
    } catch {
      toast.error("Failed to sync calendars");
    } finally {
      setSyncing(false);
    }
  }

  // Invalidate queries after edit/delete
  function handleEventSaved() {
    void queryClient.invalidateQueries({
      queryKey: ["bookings", "calendar"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["meetings", "calendar"],
    });
  }

  // ---------------------------------------------------------------------------
  // chipFor — per-event display chip (calendar name + color)
  // ---------------------------------------------------------------------------
  const chipFor = useCallback(
    (event: CalendarEvent): EventChip => ({
      label:
        event.source === "slotit"
          ? "SlotIt"
          : event.calendarName || event.accountEmail || "Calendar",
      color:
        event.source === "slotit"
          ? "#E39C43"
          : event.calendarColor || "#4285f4",
    }),
    [],
  );

  // ---------------------------------------------------------------------------
  // Navigation helpers for custom views (Day / Agenda)
  // ---------------------------------------------------------------------------
  const navigateToday = useCallback(() => setDate(new Date()), []);
  const navigatePrev = useCallback(() => {
    setDate((d) => {
      if (view === Views.DAY || view === Views.AGENDA) return subDays(d, 1);
      if (view === Views.WEEK) return subDays(d, 7);
      return subMonths(d, 1);
    });
  }, [view]);
  const navigateNext = useCallback(() => {
    setDate((d) => {
      if (view === Views.DAY || view === Views.AGENDA) return addDays(d, 1);
      if (view === Views.WEEK) return addDays(d, 7);
      return addMonths(d, 1);
    });
  }, [view]);

  // Label for the toolbar when using custom views
  const toolbarLabel = useMemo(() => {
    if (view === Views.DAY) return format(date, "EEEE, MMMM d, yyyy");
    if (view === Views.AGENDA) return format(date, "MMMM yyyy");
    if (view === Views.WEEK) {
      const ws = startOfWeek(date, { weekStartsOn: 0 });
      return `${format(ws, "MMM d")} – ${format(addDays(ws, 6), "MMM d, yyyy")}`;
    }
    return format(date, "MMMM yyyy");
  }, [date, view]);

  // Whether to render the custom view instead of react-big-calendar
  const isCustomView = view === Views.DAY || view === Views.AGENDA;

  // Shared toolbar for all views (extracted so Day/Agenda can use it too)
  function CalendarToolbar(rbcProps?: ToolbarProps<CalendarEvent, object>) {
    return (
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              rbcProps ? rbcProps.onNavigate("TODAY") : navigateToday()
            }
            className="text-sm border border-border rounded-lg px-3 py-1.5 hover:bg-muted transition"
          >
            Today
          </button>
          <button
            onClick={() =>
              rbcProps ? rbcProps.onNavigate("PREV") : navigatePrev()
            }
            className="p-1.5 border border-border rounded-lg hover:bg-muted transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              rbcProps ? rbcProps.onNavigate("NEXT") : navigateNext()
            }
            className="p-1.5 border border-border rounded-lg hover:bg-muted transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold">
            {rbcProps ? rbcProps.label : toolbarLabel}
          </span>
          {events.length > 0 && (
            <span className="text-xs text-muted-foreground font-normal">
              ({events.length})
            </span>
          )}
        </div>
        <div className="flex gap-1">
          {(["month", "week", "day", "agenda"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => {
                if (rbcProps) rbcProps.onView(v);
                handleView(v);
              }}
              className={`text-sm px-3 py-1.5 rounded-lg border transition capitalize ${
                view === v
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border hover:bg-muted"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Stable toolbar component for react-big-calendar
  const calendarComponents = useMemo(
    () => ({
      toolbar: (props: ToolbarProps<CalendarEvent, object>) =>
        CalendarToolbar(props),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events.length, view, toolbarLabel],
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-2xl font-bold">Calendar</h2>
        </div>
        <div className="flex gap-3 items-center flex-wrap">
          {/* Refresh Calendar Lists */}
          <button
            onClick={() => void handleRefreshCalendars()}
            disabled={refreshing}
            title="Refresh calendar lists from Google"
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-muted transition disabled:opacity-50"
          >
            {refreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Refresh
          </button>
          {/* Sync Calendars */}
          <button
            onClick={() => void handleSyncCalendars()}
            disabled={syncing}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-muted transition disabled:opacity-50"
          >
            {syncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Sync
          </button>
          {/* Connect Calendar */}
          <button
            onClick={() => void handleConnectCalendar()}
            disabled={connectingCalendar}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-muted transition disabled:opacity-50"
          >
            {connectingCalendar ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Image
                src="/integrations/google-calendar.svg"
                alt="Google Calendar"
                width={14}
                height={14}
                className="w-3.5 h-3.5"
              />
            )}
            Connect Calendar
          </button>
        </div>
      </div>

      {/* Calendar legend — filterable pills (matches CRM style) */}
      {calendarLegend.length > 0 && (
        <div className="flex gap-2 flex-wrap items-center mb-3">
          {calendarLegend.map(({ key, name, color }) => {
            const hidden = hiddenCalendars.has(key);
            return (
              <button
                key={key}
                onClick={() => toggleCalendar(key)}
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-all ${
                  hidden
                    ? "opacity-40 border-border"
                    : "border-border hover:bg-muted"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span
                  className={
                    hidden
                      ? "text-muted-foreground/50 line-through"
                      : "text-muted-foreground"
                  }
                >
                  {name}
                </span>
                {!hidden && (
                  <span className="text-muted-foreground/50 ml-0.5">
                    ×
                  </span>
                )}
              </button>
            );
          })}
          {hiddenCalendars.size > 0 && (
            <button
              onClick={() => setHiddenCalendars(new Set())}
              className="text-xs text-primary hover:underline ml-1"
            >
              Show all
            </button>
          )}
        </div>
      )}

      <div
        className="bg-card border border-border rounded-xl p-4 flex-1 min-h-0"
        style={{ height: "calc(100vh - 10rem)" }}
      >
        {isCustomView ? (
          <>
            {/* Shared toolbar for Day/Agenda custom views */}
            {CalendarToolbar()}

            {view === Views.DAY ? (
              <DayAgenda
                date={date}
                events={events}
                chipFor={chipFor}
                onSelectDay={(d) => setDate(d)}
                onSelectEvent={handleSelectEvent}
              />
            ) : (
              <RangeAgenda
                date={date}
                events={events}
                chipFor={chipFor}
                onSelectEvent={handleSelectEvent}
              />
            )}
          </>
        ) : (
          <Calendar
            localizer={localizer}
            events={events}
            date={date}
            view={view}
            onNavigate={handleNavigate}
            onView={handleView}
            onSelectSlot={handleSelectSlot}
            onSelectEvent={handleSelectEvent}
            selectable
            eventPropGetter={eventPropGetter}
            dayPropGetter={dayPropGetter}
            views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
            popup
            components={calendarComponents}
          />
        )}
      </div>

      {/* Floating Action Button — create new event */}
      <button
        onClick={openNewEvent}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:opacity-90 transition flex items-center justify-center"
        title="Create event"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Event Editor Modal — create or edit */}
      {editorOpen && (
        <EventEditorModal
          open={editorOpen}
          onClose={closeEditor}
          brandIds={brandIds}
          editEvent={selectedEvent}
          defaultStart={editorStart}
          defaultEnd={editorEnd}
          onSaved={handleEventSaved}
        />
      )}
    </div>
  );
}
