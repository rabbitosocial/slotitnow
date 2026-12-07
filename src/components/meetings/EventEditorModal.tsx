"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  X,
  Loader2,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Users,
  AlignLeft,
  Trash2,
  Video,
  Repeat,
  Eye,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  getGoogleCalendarStatus,
  writableCalendars,
  createGoogleCalendarEvent,
  updateGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  type GoogleCalendarEventInput,
} from "@/lib/api/google-calendar";
import type { MeetingLocation } from "@/lib/api/meetings";

/* ------------------------------------------------------------------ */
/*  Shared event interface – used by both the modal and the calendar  */
/* ------------------------------------------------------------------ */

export interface EditableEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  status: string;
  guestEmail: string;
  calendarColor?: string;
  source: "slotit" | "crm";
  // Fields needed for Google Calendar write-back
  brandId?: string;
  accountKey?: string;
  accountEmail?: string;
  calendarId?: string;
  calendarName?: string;
  externalId?: string;
  location?: MeetingLocation;
  meetLink?: string;
  timezone?: string;
  recurringEventId?: string;
  description?: string;
}

/* ------------------------------------------------------------------ */
/*  Props                                                             */
/* ------------------------------------------------------------------ */

interface Props {
  open: boolean;
  onClose: () => void;
  brandIds: string[];
  editEvent?: EditableEvent | null;
  defaultStart?: Date | null;
  defaultEnd?: Date | null;
  onSaved: () => void;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function toLocalInput(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

type RecurrenceOption = "none" | "daily" | "weekly" | "monthly" | "yearly";

const RECURRENCE_LABELS: Record<RecurrenceOption, string> = {
  none: "Does not repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const RECURRENCE_RULES: Record<RecurrenceOption, string[] | undefined> = {
  none: undefined,
  daily: ["RRULE:FREQ=DAILY"],
  weekly: ["RRULE:FREQ=WEEKLY"],
  monthly: ["RRULE:FREQ=MONTHLY"],
  yearly: ["RRULE:FREQ=YEARLY"],
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Meeting externalId is stored as `calendarId::googleEventId` in Firestore.
 * The Google Calendar API needs just the bare `googleEventId` for
 * update/delete, so strip the calendarId prefix.
 */
function bareGoogleEventId(externalId: string, calendarId?: string): string {
  if (calendarId && externalId.startsWith(calendarId + "::")) {
    return externalId.slice(calendarId.length + 2);
  }
  // Fallback: split on first "::"
  const idx = externalId.indexOf("::");
  return idx >= 0 ? externalId.slice(idx + 2) : externalId;
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export function EventEditorModal({
  open,
  onClose,
  brandIds,
  editEvent,
  defaultStart,
  defaultEnd,
  onSaved,
}: Props) {
  const isEdit = !!editEvent;
  const canEditViaGcal = editEvent
    ? editEvent.source === "crm" &&
      !!editEvent.externalId &&
      !!editEvent.accountKey &&
      !!editEvent.calendarId &&
      !!editEvent.brandId
    : true; // create mode always editable
  const readOnly = isEdit && !canEditViaGcal;

  /* ---- initial values ---- */
  const initialStart =
    editEvent?.start ?? defaultStart ?? new Date();
  const initialEnd =
    editEvent?.end ??
    defaultEnd ??
    new Date(initialStart.getTime() + 30 * 60_000);

  /* ---- form state ---- */
  const [title, setTitle] = useState(editEvent?.title ?? "");
  const [start, setStart] = useState(toLocalInput(initialStart));
  const [end, setEnd] = useState(toLocalInput(initialEnd));
  const [description, setDescription] = useState(
    editEvent?.description ?? "",
  );
  const [locationText, setLocationText] = useState(
    editEvent?.location?.text ?? "",
  );
  const [addMeet, setAddMeet] = useState(!!editEvent?.meetLink);
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees] = useState<string[]>(
    editEvent?.guestEmail ? [editEvent.guestEmail] : [],
  );
  const [selectedCalKey, setSelectedCalKey] = useState(
    editEvent?.accountKey && editEvent?.calendarId
      ? `${editEvent.accountKey}::${editEvent.calendarId}`
      : "",
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  /* ---- writable calendar options (for the picker) ---- */
  const { data: calendarOptions = [] } = useQuery({
    queryKey: ["writable-calendars", brandIds],
    enabled: brandIds.length > 0 && open,
    staleTime: 60_000,
    queryFn: async () => {
      const results = await Promise.all(
        brandIds.map(async (brandId) => {
          try {
            const status = await getGoogleCalendarStatus(brandId);
            return writableCalendars(status).map((c) => ({
              ...c,
              brandId,
            }));
          } catch {
            return [];
          }
        }),
      );
      return results.flat();
    },
  });

  // Auto-select first writable calendar when nothing is chosen yet
  useEffect(() => {
    if (!selectedCalKey && calendarOptions.length > 0) {
      const opt = calendarOptions[0];
      setSelectedCalKey(`${opt.accountKey}::${opt.calendarId}`);
    }
  }, [calendarOptions, selectedCalKey]);

  const selectedCal = useMemo(
    () =>
      calendarOptions.find(
        (c) => `${c.accountKey}::${c.calendarId}` === selectedCalKey,
      ),
    [calendarOptions, selectedCalKey],
  );

  /* ---- attendee helpers ---- */
  function addAttendees(raw: string) {
    const parts = raw
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const valid = parts.filter((p) => EMAIL_RE.test(p));
    const invalid = parts.filter((p) => !EMAIL_RE.test(p));
    if (valid.length)
      setAttendees((prev) => Array.from(new Set([...prev, ...valid])));
    if (invalid.length)
      toast.error(`Invalid email: ${invalid.join(", ")}`);
    setAttendeeInput("");
  }

  function removeAttendee(email: string) {
    setAttendees((prev) => prev.filter((e) => e !== email));
  }

  /* ---- save ---- */
  async function handleSave() {
    if (!title.trim()) return toast.error("Give the event a title");
    const startDate = new Date(start);
    const endDate = new Date(end);
    if (endDate <= startDate)
      return toast.error("End must be after start");

    // Resolve calendar target
    const cal =
      isEdit && editEvent?.accountKey && editEvent?.calendarId && editEvent?.brandId
        ? {
            brandId: editEvent.brandId,
            accountKey: editEvent.accountKey,
            calendarId: editEvent.calendarId,
          }
        : selectedCal;

    if (!cal) return toast.error("Select a calendar first");

    setSaving(true);
    try {
      // fold pending attendee input
      const pending = attendeeInput
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((p) => EMAIL_RE.test(p));
      const allAttendees = Array.from(new Set([...attendees, ...pending]));

      const input: GoogleCalendarEventInput = {
        brandId: cal.brandId,
        accountKey: cal.accountKey,
        calendarId: cal.calendarId,
        title: title.trim(),
        description: description.trim() || undefined,
        location: locationText.trim() || undefined,
        addMeet: !editEvent?.meetLink && addMeet, // only request meet creation on new events
        conferenceUrl: editEvent?.meetLink || undefined,
        recurrence: RECURRENCE_RULES[recurrence],
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        attendees: allAttendees.length > 0 ? allAttendees : undefined,
      };

      if (isEdit && editEvent?.externalId) {
        await updateGoogleCalendarEvent({
          ...input,
          eventId: bareGoogleEventId(editEvent.externalId, editEvent.calendarId),
        });
        toast.success("Event updated");
      } else {
        await createGoogleCalendarEvent(input);
        toast.success("Event created");
      }

      onSaved();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't save event",
      );
    } finally {
      setSaving(false);
    }
  }

  /* ---- delete ---- */
  async function handleDelete() {
    if (
      !editEvent?.externalId ||
      !editEvent.accountKey ||
      !editEvent.calendarId ||
      !editEvent.brandId
    ) {
      toast.error("Cannot delete — missing calendar data");
      return;
    }

    setDeleting(true);
    try {
      const googleEventId = bareGoogleEventId(editEvent.externalId, editEvent.calendarId);
      await deleteGoogleCalendarEvent({
        brandId: editEvent.brandId,
        accountKey: editEvent.accountKey,
        calendarId: editEvent.calendarId,
        eventId: googleEventId,
        ...(editEvent.recurringEventId
          ? {
              scope: "single" as const,
              recurringEventId: editEvent.recurringEventId,
            }
          : {}),
      });
      toast.success("Event deleted");
      onSaved();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't delete event",
      );
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  /* ---- render ---- */
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-card border border-border rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto">
        {/* ───── Header ───── */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            {readOnly && (
              <Eye className="w-4 h-4 text-muted-foreground" />
            )}
            {isEdit
              ? readOnly
                ? "View Event"
                : "Edit Event"
              : "New Event"}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ───── Body ───── */}
        <div className="p-4 space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5" /> Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Meeting title"
              disabled={readOnly}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          {/* Calendar picker (create mode, or editable edit mode) */}
          {calendarOptions.length > 0 && !readOnly && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5" /> Calendar
              </label>
              <div className="flex items-center gap-2">
                {selectedCal?.color && (
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: selectedCal.color }}
                  />
                )}
                <select
                  value={selectedCalKey}
                  onChange={(e) => setSelectedCalKey(e.target.value)}
                  disabled={isEdit}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                >
                  {calendarOptions.map((c) => (
                    <option
                      key={`${c.accountKey}::${c.calendarId}`}
                      value={`${c.accountKey}::${c.calendarId}`}
                    >
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Calendar info (read-only view) */}
          {readOnly && editEvent?.calendarName && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5" /> Calendar
              </label>
              <div className="flex items-center gap-2 h-9 px-3 py-1 text-sm border border-input rounded-md bg-muted/30">
                {editEvent.calendarColor && (
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: editEvent.calendarColor }}
                  />
                )}
                <span>{editEvent.calendarName}</span>
                {editEvent.accountEmail && (
                  <span className="text-muted-foreground text-xs">
                    · {editEvent.accountEmail}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* No calendars message (create mode) */}
          {!isEdit && calendarOptions.length === 0 && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
              Connect a Google Calendar to create events.
            </div>
          )}

          {/* Start / End */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Start
              </label>
              <input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                disabled={readOnly}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> End
              </label>
              <input
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                disabled={readOnly}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Location */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Location
            </label>
            <input
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="Add location"
              disabled={readOnly}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          {/* Google Meet */}
          <div className="flex items-center justify-between py-0.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5" /> Google Meet
            </label>
            {editEvent?.meetLink ? (
              <a
                href={editEvent.meetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline truncate max-w-[200px]"
              >
                Join meeting ↗
              </a>
            ) : (
              <button
                type="button"
                onClick={() => !readOnly && setAddMeet(!addMeet)}
                disabled={readOnly}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  addMeet
                    ? "bg-primary"
                    : "bg-muted-foreground/30"
                } ${readOnly ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                    addMeet
                      ? "translate-x-[18px]"
                      : "translate-x-[2px]"
                  }`}
                />
              </button>
            )}
          </div>

          {/* Repeat */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" /> Repeat
            </label>
            {editEvent?.recurringEventId ? (
              <div className="text-sm text-muted-foreground px-3 py-1 border border-input rounded-md bg-muted/30">
                Part of a recurring series
              </div>
            ) : (
              <select
                value={recurrence}
                onChange={(e) =>
                  setRecurrence(e.target.value as RecurrenceOption)
                }
                disabled={readOnly}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
              >
                {Object.entries(RECURRENCE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Attendees */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Attendees
            </label>
            {attendees.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {attendees.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-xs"
                  >
                    {email}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeAttendee(email)}
                        className="-mr-0.5 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            {!readOnly && (
              <input
                type="email"
                value={attendeeInput}
                onChange={(e) => setAttendeeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addAttendees(attendeeInput);
                  }
                }}
                onBlur={() =>
                  attendeeInput.trim() && addAttendees(attendeeInput)
                }
                placeholder="Add guest email, press Enter"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5" /> Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
              rows={3}
              disabled={readOnly}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {/* ───── Footer ───── */}
        <div className="flex items-center justify-between p-4 border-t border-border">
          {/* Delete (left side, edit mode only) */}
          <div>
            {isEdit && canEditViaGcal && !confirmDelete && (
              <button
                onClick={() => setConfirmDelete(true)}
                disabled={deleting || saving}
                className="text-sm px-3 py-2 rounded-lg text-red-500 hover:bg-red-500/10 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            {confirmDelete && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-red-500">Sure?</span>
                <button
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 transition disabled:opacity-50 flex items-center gap-1"
                >
                  {deleting && (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  )}
                  Yes, delete
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted transition"
                >
                  No
                </button>
              </div>
            )}
            {/* spacer when no delete shown */}
            {(!isEdit || readOnly) && <div />}
          </div>

          {/* Cancel / Save (right side) */}
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={saving || deleting}
              className="text-sm px-4 py-2 rounded-lg border border-border hover:bg-muted transition disabled:opacity-50"
            >
              {readOnly ? "Close" : "Cancel"}
            </button>
            {!readOnly && (
              <button
                onClick={() => void handleSave()}
                disabled={saving || deleting || (!isEdit && calendarOptions.length === 0)}
                className="text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {isEdit ? "Save" : "Create"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
