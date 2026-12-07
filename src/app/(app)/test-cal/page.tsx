"use client";

import React, { useState, useCallback, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "../calendar/calendar-theme.css";

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 0 }),
  getDay,
  locales: { "en-US": enUS },
});

function makeTestEvents() {
  const events = [];
  for (let i = 1; i <= 15; i++) {
    const day = (i % 28) + 1;
    events.push({
      id: `test-${i}`,
      title: `Test Event ${i}`,
      start: new Date(2026, 11, day, 9 + (i % 8), 0),
      end: new Date(2026, 11, day, 10 + (i % 8), 0),
    });
  }
  return events;
}

export default function TestCalPage() {
  const { profile } = useAuth();
  const [date, setDate] = useState(() => new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);
  const events = useMemo(() => makeTestEvents(), []);

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      <h2 className="text-2xl font-bold mb-3">
        Test Calendar — {events.length} events | brands: {JSON.stringify(profile?.brands)} | brandId: {profile?.brandId}
      </h2>
      <div
        className="bg-card border border-border rounded-xl p-4 flex-1 min-h-0"
        style={{ height: "calc(100vh - 10rem)" }}
      >
        <Calendar
          localizer={localizer}
          events={events}
          date={date}
          view={view}
          onNavigate={(d) => setDate(d)}
          onView={(v) => setView(v)}
          eventPropGetter={() => ({
            style: {
              backgroundColor: "#4CAF50",
              color: "#fff",
              borderRadius: "4px",
              border: "none",
              fontSize: "0.8rem",
            },
          })}
          views={[Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA]}
          popup
        />
      </div>
    </div>
  );
}
