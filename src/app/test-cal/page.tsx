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

interface CalEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  color: string;
}

// Generate mock events that match what the CRM would return
function makeMockEvents(): CalEvent[] {
  const events: CalEvent[] = [];
  const titles = [
    "HR Meeting", "BRP Standup", "Team Sync", "Design Review",
    "Sprint Planning", "1:1 Catch-up", "Client Call", "Demo Day",
    "Holiday Event", "Concert", "Release Planning", "Retrospective",
    "Board Meeting", "Product Review", "Marketing Sync",
  ];
  const colors = ["#4CAF50", "#2196F3", "#FF9800", "#9C27B0", "#E91E63", "#00BCD4"];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  for (let day = 1; day <= 28; day++) {
    const count = Math.floor(Math.random() * 4) + 1;
    for (let j = 0; j < count; j++) {
      const hour = 8 + Math.floor(Math.random() * 10);
      events.push({
        id: `mock-${day}-${j}`,
        title: titles[Math.floor(Math.random() * titles.length)],
        start: new Date(year, month, day, hour, 0),
        end: new Date(year, month, day, hour + 1, 0),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }
  return events;
}

export default function TestCalPageWrapper() {
  return (
    <Suspense fallback={<div className="p-10 text-center">Loading…</div>}>
      <TestCalPage />
    </Suspense>
  );
}

function TestCalPage() {
  const [date, setDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.MONTH);
  const events = useMemo(() => makeMockEvents(), []);

  const eventPropGetter = useCallback(
    (event: CalEvent) => ({
      style: {
        backgroundColor: event.color,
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
      toolbar: (props: ToolbarProps<CalEvent, object>) => (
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
      <h1 style={{ marginBottom: "0.5rem" }}>Test Calendar — {events.length} mock events</h1>
      <div id="debug-info" style={{ fontSize: "12px", fontFamily: "monospace", color: "#aaa", marginBottom: "8px" }}>
        events={events.length} | view={view} | date={date.toISOString().slice(0,10)}
        {events.length > 0 && ` | sample: ${events[0].title} @ ${events[0].start.toISOString()}`}
      </div>

      {/* Same container structure as the real calendar page */}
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

      {/* Raw event list to verify data */}
      <div style={{ maxHeight: "150px", overflow: "auto", fontSize: "11px", marginTop: "8px", fontFamily: "monospace" }}>
        {events.slice(0, 10).map(e => (
          <div key={e.id}>{e.title} | {e.start.toLocaleString()} - {e.end.toLocaleString()}</div>
        ))}
      </div>
    </div>
  );
}
