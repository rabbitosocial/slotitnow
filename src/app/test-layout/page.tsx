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

export default function TestLayoutPage() {
  const [date, setDate] = useState(() => new Date(2026, 11, 6));
  const [view, setView] = useState<View>(Views.MONTH);
  const events = useMemo(() => makeTestEvents(), []);

  return (
    // Replicate the exact layout structure from (app)/layout.tsx
    <div className="min-h-screen bg-background flex">
      {/* Sidebar placeholder */}
      <aside className="fixed lg:static inset-y-0 left-0 z-50 w-64 bg-card border-r border-border flex flex-col translate-x-0">
        <div className="p-6 border-b border-border">
          <span className="text-lg font-bold">SlotIt</span>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          <div className="px-3 py-2.5 text-sm text-muted-foreground">Sidebar Item 1</div>
          <div className="px-3 py-2.5 text-sm bg-primary/10 text-primary rounded-lg">Calendar</div>
          <div className="px-3 py-2.5 text-sm text-muted-foreground">Sidebar Item 3</div>
        </nav>
      </aside>

      {/* Main content - exact same structure */}
      <main className="flex-1 overflow-auto pt-14 lg:pt-0 flex flex-col min-h-0">
        <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 min-h-0">
          {/* Calendar page content — exact same structure */}
          <div className="flex flex-col flex-1 min-h-0 h-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl font-bold">Calendar — {events.length} events</h2>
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
        </div>
      </main>
    </div>
  );
}
