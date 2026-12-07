"use client";

import React, { useState, useCallback, useMemo } from "react";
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
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

// Generate test events across December 2026
function makeTestEvents() {
  const events = [];
  for (let i = 1; i <= 20; i++) {
    const day = (i % 28) + 1;
    events.push({
      id: `test-${i}`,
      title: `Meeting ${i}`,
      start: new Date(2026, 11, day, 9 + (i % 8), 0),
      end: new Date(2026, 11, day, 10 + (i % 8), 0),
      status: "confirmed",
      guestEmail: `test${i}@example.com`,
      source: "crm" as const,
    });
  }
  return events;
}

export default function TestRenderPage() {
  const [date, setDate] = useState(() => new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);
  const events = useMemo(() => makeTestEvents(), []);

  const eventPropGetter = useCallback(() => ({
    style: {
      backgroundColor: "#4CAF50",
      color: "#fff",
      borderRadius: "4px",
      border: "none",
      fontSize: "0.8rem",
    },
  }), []);

  return (
    <div style={{ padding: "2rem", background: "#0a0a0a", color: "#fff", minHeight: "100vh" }}>
      <h1 style={{ marginBottom: "1rem" }}>Calendar Test — {events.length} events</h1>
      <div id="event-list" style={{ fontSize: "0.75rem", marginBottom: "1rem", color: "#aaa" }}>
        {events.slice(0, 5).map(e => (
          <div key={e.id}>{e.title}: {e.start.toISOString()}</div>
        ))}
      </div>
      <div style={{ height: "700px", background: "#1a1a1a", borderRadius: "12px", padding: "1rem" }}>
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          view={view}
          onNavigate={(d) => setDate(d)}
          onView={(v) => setView(v)}
          eventPropGetter={eventPropGetter}
          views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
          popup
        />
      </div>
    </div>
  );
}
