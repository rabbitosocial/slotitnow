"use client";

import { useState } from "react";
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
} from "lucide-react";
import {
  doc,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import { nanoid } from "nanoid";

// Simplified event editor modal for creating / editing a meeting.
// For now creates Firestore bookings; will switch to Rabbito API
// once brandId flow + Google Calendar integration is fully wired.

interface Props {
  open: boolean;
  onClose: () => void;
  hostUid: string;
  defaultStart?: Date | null;
  defaultEnd?: Date | null;
  onSaved: () => void;
}

function toLocalInput(d: Date): string {
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

type LocationType = "google_meet" | "phone" | "in_person" | "custom";

export function EventEditorModal({
  open,
  onClose,
  hostUid,
  defaultStart,
  defaultEnd,
  onSaved,
}: Props) {
  const initialStart = defaultStart ?? new Date();
  const initialEnd =
    defaultEnd ?? new Date(initialStart.getTime() + 30 * 60 * 1000);

  const [title, setTitle] = useState("");
  const [start, setStart] = useState(toLocalInput(initialStart));
  const [end, setEnd] = useState(toLocalInput(initialEnd));
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState<LocationType>("google_meet");
  const [customLocation, setCustomLocation] = useState("");
  const [attendeeInput, setAttendeeInput] = useState("");
  const [attendees, setAttendees] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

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

  async function handleSave() {
    if (!title.trim()) return toast.error("Give the event a title");
    const startDate = new Date(start);
    const endDate = new Date(end);
    if (endDate <= startDate)
      return toast.error("End must be after start");

    setSaving(true);
    try {
      // Fold in email still in the input
      const pending = attendeeInput
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((p) => EMAIL_RE.test(p));
      const allAttendees = Array.from(new Set([...attendees, ...pending]));

      const bookingId = nanoid(16);
      const now = Timestamp.now();

      // TODO: Switch to Rabbito meetings API once brandId flow is ready.
      // For now, store as a Firestore booking.
      await setDoc(doc(db, "bookings", bookingId), {
        id: bookingId,
        hostUid,
        eventTypeId: "manual",
        guestName: allAttendees[0] || "Manual Event",
        guestEmail: allAttendees[0] || "",
        guestTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        startTime: Timestamp.fromDate(startDate),
        endTime: Timestamp.fromDate(endDate),
        status: "confirmed",
        cancelToken: nanoid(32),
        notes: [
          title.trim(),
          description.trim() ? `\n${description.trim()}` : "",
          location === "custom" && customLocation.trim()
            ? `\nLocation: ${customLocation.trim()}`
            : "",
          allAttendees.length > 1
            ? `\nAttendees: ${allAttendees.join(", ")}`
            : "",
        ].join(""),
        location,
        ...(location === "custom" && customLocation.trim()
          ? { customLocation: customLocation.trim() }
          : {}),
        createdAt: now,
      });

      toast.success("Event created");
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
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-semibold">New Event</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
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
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Date/Time */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Start
              </label>
              <input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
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
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          {/* Location */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Location
            </label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value as LocationType)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="google_meet">Google Meet</option>
              <option value="phone">Phone</option>
              <option value="in_person">In Person</option>
              <option value="custom">Custom</option>
            </select>
            {location === "custom" && (
              <input
                type="text"
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="Enter location…"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm mt-2 focus:outline-none focus:ring-2 focus:ring-ring"
              />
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
                    <button
                      type="button"
                      onClick={() => removeAttendee(email)}
                      className="-mr-0.5 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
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
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-border">
          <button
            onClick={onClose}
            disabled={saving}
            className="text-sm px-4 py-2 rounded-lg border border-border hover:bg-muted transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Create
          </button>
        </div>
      </div>
    </div>
  );
}
