"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
  type ToolbarProps,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import { Loader2 } from "lucide-react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "../(app)/calendar/calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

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

function generateCrmEvents(): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (let day = 1; day <= 31; day++) {
    const dateStr = `2026-12-${String(day).padStart(2, "0")}`;
    events.push({
      id: `daily-hr-${day}`, title: "HR",
      start: new Date(`${dateStr}T12:00:00.000Z`),
      end: new Date(`${dateStr}T12:30:00.000Z`),
      status: "confirmed", guestEmail: "",
      calendarColor: "#039BE5", source: "crm",
    });
    events.push({
      id: `daily-brp-${day}`, title: "BRP",
      start: new Date(`${dateStr}T13:45:00.000Z`),
      end: new Date(`${dateStr}T14:00:00.000Z`),
      status: "confirmed", guestEmail: "",
      calendarColor: "#7986CB", source: "crm",
    });
    events.push({
      id: `daily-standup-${day}`, title: "Standup",
      start: new Date(`${dateStr}T14:30:00.000Z`),
      end: new Date(`${dateStr}T15:00:00.000Z`),
      status: "confirmed", guestEmail: "",
      calendarColor: "#33B679", source: "crm",
    });
  }
  return events;
}

function TestRenderInner() {
  const [date, setDate] = useState(() => new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);

  // === SIMULATE EXACT SAME ASYNC PATTERN AS REAL PAGE ===
  // Phase 1: profile not loaded → brandIds empty → query disabled → isLoading=false, events=[]
  // Phase 2: profile loads → query enables → isLoading=true → show spinner
  // Phase 3: data loads → isLoading=false → events=[93 items]
  const [phase, setPhase] = useState<1 | 2 | 3>(1);
  const [crmMeetings, setCrmMeetings] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    // Phase 1 → 2: profile loads after 500ms
    const t1 = setTimeout(() => setPhase(2), 500);
    // Phase 2 → 3: CRM data loads after 1500ms
    const t2 = setTimeout(() => {
      setCrmMeetings(generateCrmEvents());
      setPhase(3);
    }, 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const isLoading = phase === 2;

  const events: CalendarEvent[] = useMemo(() => {
    return [...crmMeetings];
  }, [crmMeetings]);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor:
          event.status === "cancelled"
            ? EVENT_COLORS.cancelled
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

  const calendarComponents = useMemo(
    () => ({
      toolbar: (props: ToolbarProps<CalendarEvent, object>) => (
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <button onClick={() => props.onNavigate("TODAY")} className="text-sm border rounded-lg px-3 py-1.5">Today</button>
            <button onClick={() => props.onNavigate("PREV")} className="p-1.5 border rounded-lg">←</button>
            <button onClick={() => props.onNavigate("NEXT")} className="p-1.5 border rounded-lg">→</button>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold">{props.label}</span>
            <span className="text-xs text-muted-foreground">({events.length})</span>
          </div>
          <div className="flex gap-1">
            {(["month", "week", "day", "agenda"] as View[]).map((v) => (
              <button key={v} onClick={() => props.onView(v)}
                className={`text-sm px-3 py-1.5 rounded-lg border capitalize ${view === v ? "bg-primary text-primary-foreground" : ""}`}
              >{v}</button>
            ))}
          </div>
        </div>
      ),
    }),
    [events.length, view]
  );

  // ===== EXACT SAME LAYOUT AS (app)/layout.tsx =====
  return (
    <div className="min-h-screen bg-background flex">
      <aside className="hidden lg:flex w-64 bg-card border-r border-border flex-col">
        <div className="p-5 border-b border-border">
          <span className="text-lg font-bold">SlotIt Test</span>
        </div>
        <nav className="flex-1 p-3">
          <div className="px-3 py-2.5 text-sm text-primary bg-primary/10 rounded-lg">Calendar</div>
        </nav>
      </aside>

      <main className="flex-1 overflow-auto pt-14 lg:pt-0 flex flex-col min-h-0">
        <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 min-h-0">
          <div className="flex flex-col flex-1 min-h-0 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl font-bold">Calendar (Async Test)</h2>
              <div className="text-xs text-muted-foreground font-mono">
                Phase: {phase} | Events: {events.length} | Loading: {String(isLoading)}
              </div>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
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
                  eventPropGetter={eventPropGetter}
                  views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
                  popup
                  components={calendarComponents}
                />
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function TestRenderPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin" /></div>}>
      <TestRenderInner />
    </Suspense>
  );
}

