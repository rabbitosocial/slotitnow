"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import Image from "next/image";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import type { Booking } from "@/lib/types";
import { getGoogleCalendarAuthUrl, syncGoogleCalendar } from "@/lib/api/google-calendar";
import { listMeetings, type Meeting } from "@/lib/api/meetings";
import { EventEditorModal } from "@/components/meetings/EventEditorModal";
import { toast } from "sonner";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

// Event colors
const EVENT_COLORS: Record<string, string> = {
  confirmed: "#4CAF50",
  cancelled: "#F44336",
  rescheduled: "#FF9800",
};

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  status: string;
  guestEmail: string;
  calendarColor?: string;
  source: "slotit" | "crm";
}

export default function CalendarPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.MONTH);

  // Event editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStart, setEditorStart] = useState<Date | null>(null);
  const [editorEnd, setEditorEnd] = useState<Date | null>(null);
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [syncing, setSyncing] = useState(false);



  // All brand IDs the user has access to
  const brandIds = profile?.brands?.length
    ? profile.brands
    : profile?.brandId
      ? [profile.brandId]
      : [];

  // 1) Fetch SlotIt bookings from Firestore
  const { data: firestoreBookings = [], isLoading: loadingBookings, error: bookingsError } = useQuery({
    queryKey: ["bookings", "calendar", profile?.uid, date.getFullYear(), date.getMonth()],
    enabled: !!profile?.uid,
    retry: false, // Don't retry — fails fast if index is missing
    queryFn: async () => {
      const from = new Date(date.getFullYear(), date.getMonth() - 1, 1);
      const to = new Date(date.getFullYear(), date.getMonth() + 2, 0);
      const q = query(
        collection(db, "bookings"),
        where("hostUid", "==", profile!.uid),
        where("startTime", ">=", Timestamp.fromDate(from)),
        where("startTime", "<=", Timestamp.fromDate(to)),
        orderBy("startTime", "asc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking);
    },
  });

  // 2) Fetch CRM meetings (Google Calendar synced) across all brands via CRM API
  const { data: crmMeetings = [], isLoading: loadingMeetings, error: crmError } = useQuery({
    queryKey: ["meetings", "calendar", brandIds, date.getFullYear(), date.getMonth()],
    enabled: brandIds.length > 0,
    queryFn: async () => {
      console.log(`[Calendar] queryFn started, brands=${brandIds.join(',')}`);
      const from = new Date(date.getFullYear(), date.getMonth() - 1, 1);
      const to = new Date(date.getFullYear(), date.getMonth() + 2, 0);

      const brandResults: { brand: string; count: number; error?: string }[] = [];

      const results = await Promise.all(
        brandIds.map(async (brandId) => {
          try {
            const response = await listMeetings({
              brandId,
              from: from.toISOString(),
              to: to.toISOString(),
              limit: 200,
            });
            brandResults.push({ brand: brandId, count: response.data?.length ?? 0 });
            return response;
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error(`[Calendar] CRM meetings error for brand ${brandId}:`, err);
            brandResults.push({ brand: brandId, count: 0, error: errMsg });
            return { data: [] as Meeting[] };
          }
        })
      );

      const allMeetings = results.flatMap((r) => r.data ?? []);
      const debugParts = brandResults.map(
        (b) => `${b.brand}:${b.count}${b.error ? `(ERR:${b.error.substring(0, 50)})` : ""}`
      );
      console.log(`[Calendar] queryFn result: brands=[${debugParts.join(", ")}] total=${allMeetings.length}`);
      if (allMeetings.length > 0) {
        const sample = allMeetings[0];
        console.log('[Calendar] sample meeting from API:', JSON.stringify({
          meetingId: sample.meetingId,
          title: sample.title,
          startTime: sample.startTime,
          startTimeType: typeof sample.startTime,
          endTime: sample.endTime,
        }));
      }
      return allMeetings;
    },
  });

  // Only block on CRM meetings loading — bookings query may fail
  // (e.g. missing Firestore index) and shouldn't hold up the page
  const isLoading = loadingMeetings;

  // --- DEBUG: hardcoded test events to verify rendering in app layout ---
  const testEvents: CalendarEvent[] = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const mo = now.getMonth();
    return [
      { id: "test-1", title: "🔴 TEST: Morning Standup", start: new Date(y, mo, 6, 9, 0), end: new Date(y, mo, 6, 9, 30), status: "confirmed", guestEmail: "", calendarColor: "#FF0000", source: "crm" as const },
      { id: "test-2", title: "🟢 TEST: Afternoon Sync", start: new Date(y, mo, 8, 14, 0), end: new Date(y, mo, 8, 15, 0), status: "confirmed", guestEmail: "", calendarColor: "#00FF00", source: "crm" as const },
      { id: "test-3", title: "🔵 TEST: Dec 15 Review", start: new Date(y, mo, 15, 11, 0), end: new Date(y, mo, 15, 12, 0), status: "confirmed", guestEmail: "", calendarColor: "#0000FF", source: "crm" as const },
      { id: "test-4", title: "🟡 TEST: Dec 20 Planning", start: new Date(y, mo, 20, 10, 0), end: new Date(y, mo, 20, 11, 0), status: "confirmed", guestEmail: "", calendarColor: "#FFD700", source: "crm" as const },
      { id: "test-5", title: "🟣 TEST: Dec 25 Holiday", start: new Date(y, mo, 25, 0, 0), end: new Date(y, mo, 25, 23, 59), status: "confirmed", guestEmail: "", calendarColor: "#9C27B0", source: "crm" as const },
    ];
  }, []);

  // Merge both sources into calendar events
  const events: CalendarEvent[] = useMemo(() => {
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

    // CRM meetings (Google Calendar etc.)
    // Guard: some CRM responses may have startTime as a Timestamp object
    // instead of ISO string. Parse safely and skip invalid dates.
    const crmEvents: CalendarEvent[] = [];
    for (const m of crmMeetings) {
      const rawStart = m.startTime;
      const rawEnd = m.endTime;
      // Handle Firestore Timestamp objects ({_seconds, _nanoseconds}) or ISO strings
      const startDate = typeof rawStart === "string"
        ? new Date(rawStart)
        : rawStart && typeof rawStart === "object" && "_seconds" in (rawStart as Record<string, unknown>)
          ? new Date((rawStart as unknown as { _seconds: number })._seconds * 1000)
          : new Date(rawStart as string);
      const endDate = rawEnd
        ? typeof rawEnd === "string"
          ? new Date(rawEnd)
          : rawEnd && typeof rawEnd === "object" && "_seconds" in (rawEnd as Record<string, unknown>)
            ? new Date((rawEnd as unknown as { _seconds: number })._seconds * 1000)
            : new Date(rawEnd as string)
        : new Date(startDate.getTime() + 30 * 60000);

      // Skip events with invalid dates
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        console.warn("[Calendar] Skipping meeting with invalid date:", m.meetingId, rawStart, rawEnd);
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
      });
    }

    // Deduplicate: if a CRM meeting has a matching googleEventId in a booking, prefer CRM
    const googleEventIds = new Set(
      firestoreBookings
        .filter((b) => b.googleEventId)
        .map((b) => b.googleEventId)
    );
    const dedupedCrm = crmEvents.filter(
      (e) => !googleEventIds.has(e.id)
    );

    const allEvents = [...testEvents, ...slotitEvents, ...dedupedCrm];
    console.log(`[Calendar] events: ${testEvents.length} test + ${slotitEvents.length} slotit + ${dedupedCrm.length} crm = ${allEvents.length} total`);
    if (dedupedCrm.length > 0) {
      console.log('[Calendar] sample CRM event:', JSON.stringify({
        id: dedupedCrm[0].id,
        title: dedupedCrm[0].title,
        start: dedupedCrm[0].start.toISOString(),
        end: dedupedCrm[0].end.toISOString(),
        startValid: !isNaN(dedupedCrm[0].start.getTime()),
      }));
    }
    return allEvents;
  }, [testEvents, firestoreBookings, crmMeetings]);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor:
          event.status === "cancelled"
            ? EVENT_COLORS.cancelled
            : event.status === "rescheduled"
              ? EVENT_COLORS.rescheduled
              : event.calendarColor || EVENT_COLORS.confirmed || "#E39C43",
        color: "#fff",
        borderRadius: "4px",
        border: event.source === "slotit" ? "2px solid #E39C43" : "none",
        fontSize: "0.8rem",
      },
    }),
    []
  );

  const handleNavigate = useCallback((newDate: Date) => setDate(newDate), []);
  const handleView = useCallback((newView: View) => setView(newView), []);

  // Click on a slot to create a new event
  const handleSelectSlot = useCallback((slotInfo: SlotInfo) => {
    setEditorStart(slotInfo.start);
    setEditorEnd(slotInfo.end);
    setEditorOpen(true);
  }, []);

  // Open new event modal (FAB)
  function openNewEvent() {
    setEditorStart(null);
    setEditorEnd(null);
    setEditorOpen(true);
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
          : "Couldn't start Google Calendar connection"
      );
    } finally {
      setConnectingCalendar(false);
    }
  }

  // Sync all connected Google Calendars
  async function handleSyncCalendars() {
    setSyncing(true);
    try {
      const syncs = brandIds.map((brandId) =>
        syncGoogleCalendar({ brandId }).catch(() => null)
      );
      await Promise.all(syncs);
      await queryClient.invalidateQueries({ queryKey: ["meetings", "calendar"] });
      toast.success("Calendars synced");
    } catch {
      toast.error("Failed to sync calendars");
    } finally {
      setSyncing(false);
    }
  }

  // Stable toolbar component — avoids re-creating on every render
  const calendarComponents = useMemo(
    () => ({
      toolbar: (props: ToolbarProps<CalendarEvent, object>) => (
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => props.onNavigate("TODAY")}
              className="text-sm border border-border rounded-lg px-3 py-1.5 hover:bg-muted transition"
            >
              Today
            </button>
            <button
              onClick={() => props.onNavigate("PREV")}
              className="p-1.5 border border-border rounded-lg hover:bg-muted transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => props.onNavigate("NEXT")}
              className="p-1.5 border border-border rounded-lg hover:bg-muted transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold">{props.label}</span>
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
                onClick={() => props.onView(v)}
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
      ),
    }),
    [events.length, view],
  );

  // Render-time debug — fires every time the component renders
  console.log(`[Calendar] RENDER: isLoading=${isLoading} events=${events.length} crmRaw=${crmMeetings.length} brands=${brandIds.length} view=${view}`);

  // DOM-level diagnostic: check if events are in the DOM after render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (events.length === 0) return;
    // Wait for react-big-calendar's 2-pass measurement cycle
    const timer = setTimeout(() => {
      const rbcEvents = document.querySelectorAll('.rbc-event');
      const monthRows = document.querySelectorAll('.rbc-month-row');
      const rowContent = document.querySelectorAll('.rbc-row-content');
      const scrollContainers = document.querySelectorAll('.rbc-row-content-scroll-container');
      console.log(`[Calendar] DOM CHECK: .rbc-event=${rbcEvents.length} .rbc-month-row=${monthRows.length} .rbc-row-content=${rowContent.length} .rbc-row-content-scroll-container=${scrollContainers.length}`);
      if (rbcEvents.length > 0) {
        const first = rbcEvents[0] as HTMLElement;
        const rect = first.getBoundingClientRect();
        const styles = window.getComputedStyle(first);
        console.log(`[Calendar] FIRST EVENT DOM: rect=${JSON.stringify({top:rect.top,left:rect.left,width:rect.width,height:rect.height})} display=${styles.display} visibility=${styles.visibility} opacity=${styles.opacity}`);
        // Check parent chain for overflow clipping
        let el: HTMLElement | null = first.parentElement;
        let depth = 0;
        while (el && depth < 8) {
          const s = window.getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (s.overflow === 'hidden' || s.overflowY === 'hidden') {
            console.log(`[Calendar] CLIP PARENT (depth=${depth}): class=${el.className.substring(0,60)} overflow=${s.overflow} rect=h${r.height.toFixed(0)} scrollH=${el.scrollHeight}`);
          }
          el = el.parentElement;
          depth++;
        }
      } else {
        console.log('[Calendar] NO .rbc-event elements found in DOM despite events.length=' + events.length);
        // Check if renderForMeasure dummy is still showing
        const dummyEvents = document.querySelectorAll('.rbc-row-content .rbc-event');
        const eventRows = document.querySelectorAll('.rbc-row-content .rbc-row');
        console.log(`[Calendar] DUMMY CHECK: .rbc-event in content=${dummyEvents.length} .rbc-row in content=${eventRows.length}`);
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [events.length]);

  if (isLoading) {
    console.log('[Calendar] showing loading spinner');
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
          {/* Sync Calendars button */}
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
          {/* Connect Calendar button */}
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
          {/* Legend */}
          <div className="flex gap-4 flex-wrap">
            {Object.entries(EVENT_COLORS).map(([status, color]) => (
              <div key={status} className="flex items-center gap-1.5 text-xs">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="capitalize text-muted-foreground">
                  {status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        className="bg-card border border-border rounded-xl p-4 flex-1 min-h-0"
        style={{ height: "calc(100vh - 10rem)" }}
      >
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          view={view}
          onNavigate={handleNavigate}
          onView={handleView}
          onSelectSlot={handleSelectSlot}
          selectable
          eventPropGetter={eventPropGetter}
          views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
          showAllEvents
          popup
          components={calendarComponents}
        />
      </div>

      {/* DEBUG: event data dump — remove after fixing */}
      <details className="mt-2 text-xs font-mono bg-muted/50 rounded-lg p-2 max-h-48 overflow-auto">
        <summary className="cursor-pointer text-muted-foreground">
          Debug: {events.length} events (test=5 crm={crmMeetings.length} fb={firestoreBookings.length}) | brands=[{brandIds.join(",")}] | {crmError ? `ERR: ${String(crmError)}` : "OK"}
        </summary>
        <div className="mt-1 space-y-0.5">
          {events.slice(0, 20).map((e) => (
            <div key={e.id} className="text-[10px]">
              [{e.source}] <strong>{e.title}</strong> | {e.start?.toLocaleString?.()} → {e.end?.toLocaleString?.()} | valid={String(!isNaN(e.start?.getTime?.()))}
            </div>
          ))}
          {events.length === 0 && <div className="text-red-400">No events computed. CRM raw length: {crmMeetings.length}. Bookings: {firestoreBookings.length}.</div>}
          {events.length > 20 && <div className="text-muted-foreground">...and {events.length - 20} more</div>}
        </div>
      </details>

      {/* Floating Action Button — create new event */}
      <button
        onClick={openNewEvent}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:opacity-90 transition flex items-center justify-center"
        title="Create event"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Event Editor Modal */}
      {editorOpen && (
        <EventEditorModal
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          hostUid={profile?.uid || ""}
          defaultStart={editorStart}
          defaultEnd={editorEnd}
          onSaved={() => {
            void queryClient.invalidateQueries({
              queryKey: ["bookings", "calendar"],
            });
            void queryClient.invalidateQueries({
              queryKey: ["meetings", "calendar"],
            });
          }}
        />
      )}
    </div>
  );
}
