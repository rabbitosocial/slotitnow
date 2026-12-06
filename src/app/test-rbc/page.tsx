"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "../(app)/calendar/calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  status: string;
  calendarColor?: string;
}

// Simulate CRM API response — ISO strings parsed to Date objects
function makeCrmEvents(): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  // 50 events across Dec 2026
  for (let day = 1; day <= 25; day++) {
    const isoStart = `2026-12-${String(day).padStart(2, "0")}T14:00:00.000Z`;
    const isoEnd = `2026-12-${String(day).padStart(2, "0")}T14:30:00.000Z`;
    events.push({
      id: `crm-${day}-a`,
      title: `CRM Meeting ${day}A`,
      start: new Date(isoStart),
      end: new Date(isoEnd),
      status: "confirmed",
      calendarColor: "#0088ff",
    });
    events.push({
      id: `crm-${day}-b`,
      title: `CRM Standup ${day}B`,
      start: new Date(`2026-12-${String(day).padStart(2, "0")}T17:00:00.000Z`),
      end: new Date(`2026-12-${String(day).padStart(2, "0")}T17:30:00.000Z`),
      status: "confirmed",
      calendarColor: "#9fe1e7",
    });
  }
  return events;
}

export default function TestRbcPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [date, setDate] = useState(() => new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);

  const events = useMemo(() => makeCrmEvents(), []);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor: event.calendarColor || "#4CAF50",
        color: "#fff",
        borderRadius: "4px",
        border: "none",
        fontSize: "0.8rem",
      },
    }),
    [],
  );

  if (!mounted) return <div>Loading...</div>;

  return (
    <div style={{ padding: 20 }}>
      <h1>Test: react-big-calendar with {events.length} CRM-style events</h1>
      <p>
        Events valid: {events.filter((e) => !isNaN(e.start.getTime())).length} /{" "}
        {events.length}
      </p>
      <div style={{ height: "80vh", background: "#fff", padding: 10 }}>
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          view={view}
          onNavigate={setDate}
          onView={setView}
          eventPropGetter={eventPropGetter}
          views={[Views.MONTH, Views.WEEK, Views.DAY]}
          showAllEvents
          popup
        />
      </div>
    </div>
  );
}
