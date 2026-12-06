"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
  type SlotInfo,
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
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 0 }),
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
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState<View>(Views.MONTH);

  // Event editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStart, setEditorStart] = useState<Date | null>(null);
  const [editorEnd, setEditorEnd] = useState<Date | null>(null);
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Debug state for tracking API issues
  const [debugState, setDebugState] = useState<string>("init");
  const [debugLog, setDebugLog] = useState<string[]>([]);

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
  const { data: crmMeetings = [], isLoading: loadingMeetings, error: crmError, status: crmStatus, fetchStatus: crmFetchStatus } = useQuery({
    queryKey: ["meetings", "calendar", brandIds, date.getFullYear(), date.getMonth()],
    enabled: brandIds.length > 0,
    queryFn: async () => {
      setDebugLog(prev => [...prev, `queryFn started, brands=${brandIds.join(',')}`]);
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
      // Update debug state
      const debugParts = brandResults.map(
        (b) => `${b.brand}:${b.count}${b.error ? `(ERR:${b.error.substring(0, 50)})` : ""}`
      );
      const debugMsg = `brands=[${debugParts.join(", ")}] total=${allMeetings.length}`;
      setDebugState(debugMsg);
      setDebugLog(prev => [...prev, debugMsg]);
      console.log('[Calendar] queryFn result:', debugMsg);
      return allMeetings;
    },
  });

  // Only block on CRM meetings loading — bookings query may fail
  // (e.g. missing Firestore index) and shouldn't hold up the page
  const isLoading = loadingMeetings;

  // --- TEST DATA (remove once calendar works) ---
  const testEvents: CalendarEvent[] = useMemo(() => [
    {
      id: "test-1",
      title: "TEST: Morning Standup",
      start: new Date(2026, 11, 6, 9, 0),
      end: new Date(2026, 11, 6, 9, 30),
      status: "confirmed",
      guestEmail: "test@example.com",
      source: "crm" as const,
    },
    {
      id: "test-2",
      title: "TEST: Afternoon Meeting",
      start: new Date(2026, 11, 6, 14, 0),
      end: new Date(2026, 11, 6, 15, 0),
      status: "confirmed",
      guestEmail: "test@example.com",
      source: "crm" as const,
    },
    {
      id: "test-3",
      title: "TEST: Dec 10 Event",
      start: new Date(2026, 11, 10, 11, 0),
      end: new Date(2026, 11, 10, 12, 0),
      status: "confirmed",
      guestEmail: "test@example.com",
      source: "crm" as const,
    },
  ], []);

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

    // Include test events so we can verify rendering works
    return [...testEvents, ...slotitEvents, ...dedupedCrm];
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

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Debug banner — remove once calendar is confirmed working
  const sampleMeeting = crmMeetings[0];
  const sampleInfo = sampleMeeting
    ? ` | sample: ${JSON.stringify({ id: sampleMeeting.meetingId, title: sampleMeeting.title?.substring(0, 20), startTime: String(sampleMeeting.startTime)?.substring(0, 30), type: typeof sampleMeeting.startTime })}`
    : " | no meetings";
  const loadingInfo = `loading=[bookings:${loadingBookings},meetings:${loadingMeetings}] status=${crmStatus} fetch=${crmFetchStatus} testEvents=${testEvents.length}`;
  const profileInfo = `profile=${profile ? `uid=${profile.uid?.substring(0,8)} brands=${brandIds.length}` : 'null'}`;
  const debugInfo = `${debugState} | events=${events.length} | bookings=${firestoreBookings.length} | ${loadingInfo} | ${profileInfo}${sampleInfo}${crmError ? ` | CRM-ERR: ${String(crmError)}` : ""}${bookingsError ? ` | BOOKINGS-ERR: ${String(bookingsError).substring(0, 80)}` : ""}`;

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      {/* Debug banner — remove once calendar is confirmed working */}
      <div className="mb-2 px-3 py-1.5 bg-yellow-500/10 border border-yellow-500/30 rounded text-xs font-mono text-yellow-200 break-all">
        <div>{debugInfo}</div>
        {debugLog.length > 0 && (
          <div className="mt-1 pt-1 border-t border-yellow-500/20">
            {debugLog.map((l, i) => <div key={i}>→ {l}</div>)}
          </div>
        )}
      </div>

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
          popup
          components={{
            toolbar: (props) => (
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
                <span className="font-semibold">{props.label}</span>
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
          }}
        />
      </div>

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
