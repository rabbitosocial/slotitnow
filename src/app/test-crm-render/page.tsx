"use client";

import { Suspense, useMemo, useState, useCallback } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
  type ToolbarProps,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "../(app)/calendar/calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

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

// Mock CRM API response — same format as the real API
const mockCrmResponse = {
  data: [
    { meetingId: "m1", source: "google", status: "scheduled", title: "HR Meeting", startTime: "2026-12-06T14:00:00.000Z", endTime: "2026-12-06T15:00:00.000Z", calendarName: "Maz", calendarColor: "#4CAF50", guestEmail: "guest@test.com", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m2", source: "google", status: "scheduled", title: "BRP Standup", startTime: "2026-12-07T13:00:00.000Z", endTime: "2026-12-07T13:30:00.000Z", calendarName: "Rabbito", calendarColor: "#2196F3", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m3", source: "calendly", status: "scheduled", title: "30 Minute Meeting", startTime: "2026-12-08T16:00:00.000Z", endTime: "2026-12-08T16:30:00.000Z", calendarName: "Calendly", calendarColor: "#FF9800", guestEmail: "client@example.com", guestName: "Client Name", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m4", source: "google", status: "scheduled", title: "Holiday Event", startTime: "2026-12-25T00:00:00.000Z", endTime: "2026-12-25T23:59:59.000Z", calendarName: "Holidays in Canada", calendarColor: "#9C27B0", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m5", source: "google", status: "canceled", title: "Cancelled Call", startTime: "2026-12-10T18:00:00.000Z", endTime: "2026-12-10T18:30:00.000Z", calendarName: "Maz", calendarColor: "#4CAF50", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m6", source: "google", status: "scheduled", title: "Design Review", startTime: "2026-12-12T15:00:00.000Z", endTime: "2026-12-12T16:00:00.000Z", calendarName: "Objex", calendarColor: "#E91E63", guestEmail: "designer@test.com", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m7", source: "google", status: "scheduled", title: "Sprint Planning", startTime: "2026-12-15T14:00:00.000Z", endTime: "2026-12-15T15:00:00.000Z", calendarName: "Rabbito", calendarColor: "#2196F3", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m8", source: "google", status: "scheduled", title: "Team Sync", startTime: "2026-12-17T16:00:00.000Z", endTime: "2026-12-17T16:30:00.000Z", calendarName: "Maz", calendarColor: "#4CAF50", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m9", source: "google", status: "scheduled", title: "Concert: Jazz Night", startTime: "2026-12-20T01:00:00.000Z", endTime: "2026-12-20T04:00:00.000Z", calendarName: "Orléans Events", calendarColor: "#00BCD4", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
    { meetingId: "m10", source: "google", status: "scheduled", title: "Board Meeting", startTime: "2026-12-22T18:00:00.000Z", endTime: "2026-12-22T19:00:00.000Z", calendarName: "Rabbito", calendarColor: "#2196F3", guestEmail: "", created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z" },
  ],
  pagination: { hasMore: false, nextCursor: null, limit: 200 },
};

// Use the EXACT same parsing logic as the real calendar page
function parseCrmMeetings(crmMeetings: typeof mockCrmResponse.data): CalendarEvent[] {
  const crmEvents: CalendarEvent[] = [];
  for (const m of crmMeetings) {
    const rawStart = m.startTime;
    const rawEnd = m.endTime;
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

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      console.warn("[TestCRM] Skipping invalid:", m.meetingId, rawStart, rawEnd);
      continue;
    }

    crmEvents.push({
      id: m.meetingId,
      title: m.title || "Meeting",
      start: startDate,
      end: endDate,
      status: m.status === "canceled" ? "cancelled" : "confirmed",
      guestEmail: m.guestEmail || "",
      calendarColor: m.calendarColor,
      source: "crm" as const,
    });
  }
  return crmEvents;
}

export default function TestCrmRenderPageWrapper() {
  return (
    <Suspense fallback={<div className="p-10 text-center">Loading…</div>}>
      <TestCrmRenderPage />
    </Suspense>
  );
}

function TestCrmRenderPage() {
  const [date, setDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.MONTH);

  const events = useMemo(() => parseCrmMeetings(mockCrmResponse.data), []);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor:
          event.status === "cancelled" ? "#F44336" : event.calendarColor || "#4CAF50",
        color: "#fff",
        borderRadius: "4px",
        border: "none",
        fontSize: "0.8rem",
      },
    }),
    [],
  );

  const calendarComponents = useMemo(
    () => ({
      toolbar: (props: ToolbarProps<CalendarEvent, object>) => (
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <button onClick={() => props.onNavigate("TODAY")} className="text-sm border rounded px-3 py-1.5">Today</button>
            <button onClick={() => props.onNavigate("PREV")} className="p-1.5 border rounded">◀</button>
            <button onClick={() => props.onNavigate("NEXT")} className="p-1.5 border rounded">▶</button>
          </div>
          <span className="font-semibold">{props.label} ({events.length} events)</span>
          <div className="flex gap-1">
            {(["month", "week", "day", "agenda"] as View[]).map((v) => (
              <button key={v} onClick={() => props.onView(v)}
                className={`text-sm px-3 py-1.5 rounded border capitalize ${view === v ? "bg-blue-600 text-white" : ""}`}
              >{v}</button>
            ))}
          </div>
        </div>
      ),
    }),
    [events.length, view],
  );

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", padding: "1rem", background: "#0a0a0a", color: "#fff" }}>
      <h1 style={{ marginBottom: "0.5rem" }}>Test CRM Render — {events.length} events from mock CRM data</h1>
      <div style={{ fontSize: "11px", fontFamily: "monospace", color: "#aaa", marginBottom: "8px" }}>
        Parsing uses EXACT same logic as calendar page. If events show here but not on /calendar, the issue is data loading.
      </div>

      {/* Same container as real calendar */}
      <div
        className="bg-card border border-border rounded-xl p-4 flex-1 min-h-0"
        style={{ height: "calc(100vh - 10rem)" }}
      >
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          view={view}
          onNavigate={setDate}
          onView={setView}
          showAllEvents
          popup
          eventPropGetter={eventPropGetter}
          views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
          components={calendarComponents}
        />
      </div>

      <div style={{ maxHeight: "120px", overflow: "auto", fontSize: "11px", marginTop: "8px", fontFamily: "monospace" }}>
        {events.map(e => (
          <div key={e.id} style={{ color: e.status === "cancelled" ? "#f88" : "#8f8" }}>
            [{e.source}] {e.title} | {e.start.toLocaleString()} → {e.end.toLocaleString()} | color={e.calendarColor}
          </div>
        ))}
      </div>
    </div>
  );
}
