"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
}

const TEST_EVENTS: CalendarEvent[] = [
  {
    id: "test-1",
    title: "TEST: Morning Standup",
    start: new Date(2026, 11, 6, 9, 0),
    end: new Date(2026, 11, 6, 9, 30),
    status: "confirmed",
  },
  {
    id: "test-2",
    title: "TEST: Afternoon Meeting",
    start: new Date(2026, 11, 6, 14, 0),
    end: new Date(2026, 11, 6, 15, 0),
    status: "confirmed",
  },
  {
    id: "test-3",
    title: "TEST: Dec 10 Event",
    start: new Date(2026, 11, 10, 11, 0),
    end: new Date(2026, 11, 10, 12, 0),
    status: "confirmed",
  },
  {
    id: "test-4",
    title: "TEST: All Day Event",
    start: new Date(2026, 11, 8),
    end: new Date(2026, 11, 8),
    status: "confirmed",
  },
  {
    id: "test-5",
    title: "TEST: Multi-day",
    start: new Date(2026, 11, 15, 9, 0),
    end: new Date(2026, 11, 17, 17, 0),
    status: "confirmed",
  },
];

export default function TestCalendarPage() {
  const [date, setDate] = useState(new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor: "#4CAF50",
        color: "#fff",
        borderRadius: "4px",
        border: "none",
        fontSize: "0.8rem",
      },
    }),
    []
  );

  const handleNavigate = useCallback((newDate: Date) => setDate(newDate), []);
  const handleView = useCallback((newView: View) => setView(newView), []);

  return (
    <div style={{ padding: "20px", height: "100vh", display: "flex", flexDirection: "column" }}>
      <h1 style={{ marginBottom: "10px", fontSize: "24px", fontWeight: "bold" }}>
        Test Calendar — {TEST_EVENTS.length} events loaded
      </h1>
      <p style={{ marginBottom: "10px", color: "#888" }}>
        Events: {TEST_EVENTS.map(e => e.title).join(", ")}
      </p>
      <div
        style={{ flex: 1, minHeight: 0, border: "1px solid #333", borderRadius: "8px", padding: "16px" }}
      >
        <Calendar
          localizer={localizer}
          events={TEST_EVENTS}
          date={date}
          view={view}
          onNavigate={handleNavigate}
          onView={handleView}
          eventPropGetter={eventPropGetter}
          views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
          showAllEvents
          popup
          components={{
            toolbar: (props) => (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <button onClick={() => props.onNavigate("TODAY")} style={{ padding: "4px 12px", border: "1px solid #555", borderRadius: "6px" }}>Today</button>
                  <button onClick={() => props.onNavigate("PREV")} style={{ padding: "4px 8px", border: "1px solid #555", borderRadius: "6px" }}><ChevronLeft size={16} /></button>
                  <button onClick={() => props.onNavigate("NEXT")} style={{ padding: "4px 8px", border: "1px solid #555", borderRadius: "6px" }}><ChevronRight size={16} /></button>
                </div>
                <span style={{ fontWeight: 600 }}>{props.label}</span>
                <div style={{ display: "flex", gap: "4px" }}>
                  {(["month", "week", "day", "agenda"] as View[]).map((v) => (
                    <button
                      key={v}
                      onClick={() => props.onView(v)}
                      style={{
                        padding: "4px 12px",
                        border: "1px solid #555",
                        borderRadius: "6px",
                        background: view === v ? "#D9A04F" : "transparent",
                        color: view === v ? "#000" : "inherit",
                        textTransform: "capitalize",
                      }}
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
    </div>
  );
}
