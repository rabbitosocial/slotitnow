"use client";

import { useMemo, useState } from "react";
import {
  format,
  addDays,
  startOfDay,
  differenceInCalendarDays,
  isSameDay,
  startOfMonth,
  endOfMonth,
  subMonths,
  addMonths,
} from "date-fns";
import { MapPin, Repeat, RotateCcw } from "lucide-react";
import type { EditableEvent } from "@/components/meetings/EventEditorModal";
import {
  AllDayChip,
  EventRow,
  isAllDay,
  overlapsDay,
  type EventChip,
} from "./agenda-parts";

// Agenda (range) view: a vertical list of days between a From/To bound, each
// with its events rendered using the same style cues as the Day view (time
// column + bordered card with colored left accent + metadata chips). Replaces
// react-big-calendar's built-in agenda table.
// Ported from the CRM's range-agenda.tsx — uses EditableEvent instead of Meeting.

const MAX_RANGE_DAYS = 420;

// Quick date range presets
const PRESETS = [
  { label: "This month", from: () => startOfMonth(new Date()), to: () => endOfMonth(new Date()) },
  { label: "Next month", from: () => startOfMonth(addMonths(new Date(), 1)), to: () => endOfMonth(addMonths(new Date(), 1)) },
  { label: "Last month", from: () => startOfMonth(subMonths(new Date(), 1)), to: () => endOfMonth(subMonths(new Date(), 1)) },
  { label: "Next 30 days", from: () => startOfDay(new Date()), to: () => addDays(new Date(), 30) },
  { label: "Next 90 days", from: () => startOfDay(new Date()), to: () => addDays(new Date(), 90) },
];

interface Props {
  date: Date; // current navigation date (drives default range)
  events: EditableEvent[];
  chipFor: (e: EditableEvent) => EventChip;
  onSelectEvent: (e: EditableEvent) => void;
}

export function RangeAgenda({ date, events, chipFor, onSelectEvent }: Props) {
  // Default range: the month of the current navigation date
  const [from, setFrom] = useState<Date>(() => startOfMonth(date));
  const [to, setTo] = useState<Date>(() => endOfMonth(date));

  const now = new Date();

  // Build one group per day in [from, to] that has events
  const days = useMemo(() => {
    const first = startOfDay(from);
    const span = Math.min(
      differenceInCalendarDays(startOfDay(to), first) + 1,
      MAX_RANGE_DAYS,
    );
    const out: { day: Date; allDay: EditableEvent[]; timed: EditableEvent[] }[] = [];
    for (let i = 0; i < span; i++) {
      const day = addDays(first, i);
      const onDay = events.filter((e) => overlapsDay(e, day));
      if (onDay.length === 0) continue;
      const ad = onDay.filter(isAllDay);
      const ti = onDay
        .filter((e) => !isAllDay(e))
        .sort((a, b) => a.start.getTime() - b.start.getTime());
      out.push({ day, allDay: ad, timed: ti });
    }
    return out;
  }, [from, to, events]);

  function applyPreset(p: (typeof PRESETS)[number]) {
    setFrom(p.from());
    setTo(p.to());
  }

  function resetRange() {
    setFrom(startOfMonth(date));
    setTo(endOfMonth(date));
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Filter bar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {/* Preset dropdown */}
        <select
          className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          value=""
          onChange={(e) => {
            const idx = Number(e.target.value);
            if (!isNaN(idx) && PRESETS[idx]) applyPreset(PRESETS[idx]);
          }}
        >
          <option value="" disabled>
            Quick range…
          </option>
          {PRESETS.map((p, i) => (
            <option key={p.label} value={i}>
              {p.label}
            </option>
          ))}
        </select>

        {/* From date */}
        <label className="flex items-center gap-1 text-sm text-muted-foreground">
          From
          <input
            type="date"
            className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={format(from, "yyyy-MM-dd")}
            onChange={(e) => {
              const d = new Date(e.target.value + "T00:00:00");
              if (!isNaN(d.getTime())) setFrom(d);
            }}
          />
        </label>

        {/* To date */}
        <label className="flex items-center gap-1 text-sm text-muted-foreground">
          To
          <input
            type="date"
            className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            value={format(to, "yyyy-MM-dd")}
            onChange={(e) => {
              const d = new Date(e.target.value + "T00:00:00");
              if (!isNaN(d.getTime())) setTo(d);
            }}
          />
        </label>

        {/* Reset */}
        <button
          onClick={resetRange}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted transition"
          title="Reset to current month"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {/* Count */}
        <span className="ml-auto text-xs text-muted-foreground">
          {days.reduce((n, d) => n + d.allDay.length + d.timed.length, 0)}{" "}
          events across{" "}
          {differenceInCalendarDays(to, from) + 1} days
        </span>
      </div>

      {/* Event list */}
      {days.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-sm text-muted-foreground">
          <span>Nothing scheduled</span>
          <span className="text-xs">
            {format(from, "MMM d")} – {format(to, "MMM d, yyyy")}
          </span>
        </div>
      ) : (
        <div className="flex-1 space-y-5 overflow-y-auto pr-1">
          {days.map(({ day, allDay, timed }) => {
            const today = isSameDay(day, now);
            return (
              <div key={day.toISOString()}>
                {/* Sticky day header */}
                <div className="sticky top-0 z-10 flex items-baseline gap-2 bg-background/95 pb-2 pt-1 backdrop-blur">
                  <span
                    className={`text-sm font-bold uppercase tracking-tight ${today ? "text-primary" : ""}`}
                  >
                    {format(day, "EEE, MMM d")}
                  </span>
                  {today && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                      Today
                    </span>
                  )}
                </div>

                {allDay.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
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

                <div className="space-y-2">
                  {timed.map((e) => (
                    <EventRow
                      key={e.id}
                      event={e}
                      chip={chipFor(e)}
                      onSelect={onSelectEvent}
                      now={now}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer legend */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-[11px] text-muted-foreground">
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
