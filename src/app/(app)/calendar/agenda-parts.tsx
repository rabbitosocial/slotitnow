"use client";

import { format, startOfDay, endOfDay, isSameDay, isWithinInterval } from "date-fns";
import { MapPin, Video, Repeat, Dot } from "lucide-react";
import type { EditableEvent } from "@/components/meetings/EventEditorModal";

// Shared building blocks for the custom agenda-style views (Day + Agenda range).
// Adapted from the CRM's agenda-parts.tsx but uses SlotIt's EditableEvent type
// (start/end as Date objects) instead of CRM's Meeting type (startTime/endTime
// as strings).

export interface EventChip {
  label: string;
  color: string;
}

/** All-day heuristic: midnight start, span is a multiple of 24 h. */
export function isAllDay(e: EditableEvent): boolean {
  if (e.start.getHours() !== 0 || e.start.getMinutes() !== 0) return false;
  if (!e.end) return false;
  const span = e.end.getTime() - e.start.getTime();
  return span >= 24 * 60 * 60 * 1000 && span % (24 * 60 * 60 * 1000) === 0;
}

/** Does the event overlap the given calendar day? */
export function overlapsDay(e: EditableEvent, day: Date): boolean {
  if (isAllDay(e)) {
    // end is exclusive for all-day spans; clamp to the last covered day.
    const last = e.end ? new Date(e.end.getTime() - 1) : e.start;
    return isWithinInterval(day, {
      start: startOfDay(e.start),
      end: endOfDay(last),
    });
  }
  return isSameDay(e.start, day);
}

/** A single all-day event rendered as a soft tinted pill. */
export function AllDayChip({
  event,
  chip,
  onSelect,
}: {
  event: EditableEvent;
  chip: EventChip;
  onSelect: (e: EditableEvent) => void;
}) {
  return (
    <button
      onClick={() => onSelect(event)}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:brightness-110"
      style={{ backgroundColor: `${chip.color}26`, color: chip.color }}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: chip.color }}
      />
      {event.title || "(no title)"}
    </button>
  );
}

/**
 * A single timed event rendered as a card: time column + bordered card with a
 * colored left accent and metadata chips.
 */
export function EventRow({
  event,
  chip,
  onSelect,
  now,
}: {
  event: EditableEvent;
  chip: EventChip;
  onSelect: (e: EditableEvent) => void;
  now: Date;
}) {
  const start = event.start;
  const end = event.end;
  const ongoing = end ? now >= start && now < end : false;
  const place = event.location?.text;

  return (
    <button
      onClick={() => onSelect(event)}
      className="flex w-full items-stretch gap-3 text-left"
    >
      {/* Time column */}
      <div className="w-14 shrink-0 pt-2 text-right">
        <div className="text-sm font-semibold leading-none">
          {format(start, "h:mm")}
        </div>
        <div className="mt-0.5 text-[10px] font-medium uppercase text-muted-foreground">
          {format(start, "a")}
        </div>
      </div>

      {/* Event card */}
      <div
        className={`flex-1 rounded-lg border p-3 transition-colors hover:bg-muted/40 ${ongoing ? "ring-1 ring-primary" : ""}`}
        style={{
          borderLeft: `3px solid ${chip.color}`,
          ...(ongoing ? { backgroundColor: `${chip.color}14` } : {}),
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="font-semibold leading-snug">
            {event.title || "(no title)"}
          </span>
          {end && (
            <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">
              {format(start, "h:mm")}–{format(end, "h:mm a")}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            {place ? <MapPin className="h-3 w-3 shrink-0" /> : null}
            {place ?? chip.label}
          </span>
          {event.recurringEventId && (
            <>
              <Dot className="h-3 w-3 shrink-0" />
              <span className="inline-flex items-center gap-1">
                <Repeat className="h-3 w-3 shrink-0" />
                Repeats
              </span>
            </>
          )}
          {event.meetLink && (
            <>
              <Dot className="h-3 w-3 shrink-0" />
              <span className="inline-flex items-center gap-1 text-primary">
                <Video className="h-3 w-3 shrink-0" />
                Meet
              </span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}
