"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import {
  Calendar,
  dateFnsLocalizer,
  type View,
  Views,
} from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { enUS } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import type { Booking } from "@/lib/types";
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
}

export default function CalendarPage() {
  const { profile } = useAuth();
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState<View>(Views.MONTH);

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ["bookings", "calendar", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const q = query(
        collection(db, "bookings"),
        where("hostUid", "==", profile!.uid)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking);
    },
  });

  const events: CalendarEvent[] = useMemo(
    () =>
      bookings.map((b) => ({
        id: b.id,
        title: `${b.guestName}`,
        start: b.startTime.toDate(),
        end: b.endTime.toDate(),
        status: b.status,
        guestEmail: b.guestEmail,
      })),
    [bookings]
  );

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => ({
      style: {
        backgroundColor: EVENT_COLORS[event.status] || "#E39C43",
        color: "#fff",
      },
    }),
    []
  );

  const handleNavigate = useCallback((newDate: Date) => setDate(newDate), []);
  const handleView = useCallback((newView: View) => setView(newView), []);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-2xl font-bold">Calendar</h2>
        </div>
        {/* Legend */}
        <div className="flex gap-4 flex-wrap">
          {Object.entries(EVENT_COLORS).map(([status, color]) => (
            <div key={status} className="flex items-center gap-1.5 text-xs">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="capitalize text-muted-foreground">{status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-4 flex-1 min-h-0">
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
    </div>
  );
}
