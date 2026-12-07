"use client";

import { useMemo } from "react";
import { format, addDays, startOfWeek, isSameDay } from "date-fns";
import { MapPin, Repeat } from "lucide-react";
import type { EditableEvent } from "@/components/meetings/EventEditorModal";
import {
  AllDayChip,
  EventRow,
  isAllDay,
  overlapsDay,
  type EventChip,
} from "./agenda-parts";

// Agenda-style Day view: a week strip + a vertical list of the day's events as
// cards (time, title, place, calendar accent). Replaces react-big-calendar's
// hour-grid Day view, which wastes screen on empty overnight hours.
// Ported from the CRM's day-agenda.tsx — uses EditableEvent instead of Meeting.

interface Props {
  date: Date;
  events: EditableEvent[];
  chipFor: (e: EditableEvent) => EventChip;
  onSelectDay: (d: Date) => void;
  onSelectEvent: (e: EditableEvent) => void;
}

export function DayAgenda({
  date,
  events,
  chipFor,
  onSelectDay,
  onSelectEvent,
}: Props) {
  const tz = useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZoneName: "long",
      }).formatToParts(date);
      return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
    } catch {
      return "";
    }
  }, [date]);

  const now = new Date();

  // Days of the current week (Sun start), with a dot when something's on.
  const weekDays = useMemo(() => {
    const first = startOfWeek(date, { weekStartsOn: 0 });
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(first, i);
      return { d, hasEvents: events.some((e) => overlapsDay(e, d)) };
    });
  }, [date, events]);

  const { allDay, timed } = useMemo(() => {
    const onDay = events.filter((e) => overlapsDay(e, date));
    const allDayEvents = onDay.filter(isAllDay);
    const timedEvents = onDay
      .filter((e) => !isAllDay(e))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    return { allDay: allDayEvents, timed: timedEvents };
  }, [events, date]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Big date header */}
      <h2 className="px-1 text-2xl font-bold uppercase tracking-tight">
        {format(date, "EEEE, MMM d")}
      </h2>

      {/* Week strip */}
      <div className="mt-3 grid grid-cols-7 gap-1">
        {weekDays.map(({ d, hasEvents }) => {
          const selected = isSameDay(d, date);
          const isToday = isSameDay(d, now);
          return (
            <button
              key={d.toISOString()}
              onClick={() => onSelectDay(d)}
              className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-center transition-colors ${
                selected ? "bg-primary/10" : "hover:bg-muted/60"
              }`}
            >
              <span className="text-[10px] font-medium uppercase text-muted-foreground">
                {format(d, "EEEEE")}
              </span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${
                  selected
                    ? "bg-primary font-semibold text-primary-foreground"
                    : isToday
                      ? "font-semibold text-primary"
                      : ""
                }`}
              >
                {format(d, "d")}
              </span>
              <span
                className={`h-1 w-1 rounded-full ${
                  hasEvents && !selected ? "bg-primary/70" : "bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* All-day row */}
      {allDay.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-b pb-3">
          {allDay.map((e) => (
            <AllDayChip
              key={e.id}
              event={e}
              chip={chipFor(e)}
              onSelect={onSelectEvent}
            />
          ))}
        </div>
      )}

      {/* Timed events */}
      <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
        {timed.length === 0 && allDay.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-sm text-muted-foreground">
            <span>Nothing scheduled</span>
            <span className="text-xs">
              for {format(date, "EEEE, MMMM d")}
            </span>
          </div>
        ) : (
          timed.map((e) => (
            <EventRow
              key={e.id}
              event={e}
              chip={chipFor(e)}
              onSelect={onSelectEvent}
              now={now}
            />
          ))
        )}
      </div>

      {/* Footer: timezone + legend */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-[11px] text-muted-foreground">
        {tz && <span>{tz}</span>}
        <span className="inline-flex items-center gap-1">
          <Repeat className="h-3 w-3" />
          Repeating series
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3" />
          Location
        </span>
      </div>
    </div>
  );
}
