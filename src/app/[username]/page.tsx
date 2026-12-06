"use client";

import { Suspense, useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firestore";
import type { UserProfile, EventType, AvailabilityRule, Booking } from "@/lib/types";
import {
  format,
  addDays,
  startOfDay,
  isSameDay,
  setHours,
  setMinutes,
  addMinutes,
  isBefore,
  isAfter,
  isToday,
  isWeekend,
} from "date-fns";
import { Loader2, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { nanoid } from "nanoid";

/* ------------------------------------------------------------------ */
/*  Brand tokens                                                       */
/* ------------------------------------------------------------------ */

const INK = "#1B1B1B";           // selected / primary text
const SECONDARY = "#4A3F35";     // secondary text
const HINT = "#6B5A4A";          // hint / muted text
const GOLD = "#D9A04F";          // accent / dot
const GOLD_DARK = "#B47A26";     // "It" in footer
const BORDER = "#EBDDC0";        // soft tan border
const BORDER_MUTED = "#F0E8D8";  // disabled border
const MUTED_TEXT = "#B5A48E";    // disabled / unavailable text
const PAGE_BG = "#F8F2E6";       // page background

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const RESERVED_ROUTES = new Set([
  "calendar", "events", "settings", "availability", "billing",
  "overview", "login", "signup", "pricing", "api", "admin",
]);

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface DisplaySlot {
  start: Date;
  end: Date;
  label: string;
  available: boolean;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function getTimezoneDisplay(tz: string): { city: string; abbr: string } {
  const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "short",
    }).formatToParts(new Date());
    const abbrPart = parts.find((p) => p.type === "timeZoneName");
    return { city, abbr: abbrPart?.value || "" };
  } catch {
    return { city, abbr: "" };
  }
}

function getLocationLabel(et: EventType): string {
  switch (et.location) {
    case "google_meet": return "Video";
    case "phone": return "Phone";
    case "in_person": return "In Person";
    default: return et.customLocation || "Video";
  }
}

/** Round up to the next 5-minute boundary, at least 5 min from now. */
function getTalkNowStart(): Date {
  const target = addMinutes(new Date(), 5);
  const m = target.getMinutes();
  const rounded = Math.ceil(m / 5) * 5;
  const result = new Date(target);
  result.setMinutes(rounded, 0, 0);
  return result;
}

/** Compute available time slots for a given date + event type. */
function computeSlots(
  date: Date,
  eventType: EventType,
  availability: AvailabilityRule[],
  existingBookings: Booking[],
): DisplaySlot[] {
  const rule = availability.find((r) => r.dayOfWeek === date.getDay());
  if (!rule || !rule.enabled) return [];

  const [startH, startM] = rule.startTime.split(":").map(Number);
  const [endH, endM] = rule.endTime.split(":").map(Number);

  const dayStart = setMinutes(setHours(date, startH), startM);
  const dayEnd = setMinutes(setHours(date, endH), endM);
  const duration = eventType.duration;
  const buffer = eventType.bufferAfter || 0;

  const slots: DisplaySlot[] = [];
  let cursor = dayStart;

  while (addMinutes(cursor, duration).getTime() <= dayEnd.getTime()) {
    const slotEnd = addMinutes(cursor, duration);
    const isPast = isBefore(cursor, new Date());
    const hasConflict = existingBookings.some((b) => {
      if (b.status === "cancelled") return false;
      const bStart = b.startTime.toDate();
      const bEnd = b.endTime.toDate();
      return isBefore(cursor, bEnd) && isAfter(slotEnd, bStart);
    });

    slots.push({
      start: cursor,
      end: slotEnd,
      label: format(cursor, "h:mm a"),
      available: !isPast && !hasConflict,
    });

    cursor = addMinutes(cursor, duration + buffer);
  }

  return slots;
}

/* ------------------------------------------------------------------ */
/*  Root export                                                        */
/* ------------------------------------------------------------------ */

export default function PublicBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: GOLD }} />
        </div>
      }
    >
      <BookingPageContent />
    </Suspense>
  );
}

/* ------------------------------------------------------------------ */
/*  Main content                                                       */
/* ------------------------------------------------------------------ */

function BookingPageContent() {
  const { username } = useParams<{ username: string }>();
  const formRef = useRef<HTMLDivElement>(null);

  /* ---- data ---- */
  const [loading, setLoading] = useState(true);
  const [hostProfile, setHostProfile] = useState<UserProfile | null>(null);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [availability, setAvailability] = useState<AvailabilityRule[]>([]);
  const [existingBookings, setExistingBookings] = useState<Booking[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [resolvedBrandId, setResolvedBrandId] = useState<string | null>(null);

  /* ---- UI state ---- */
  const [selectedDuration, setSelectedDuration] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<DisplaySlot | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfDay(new Date()));

  /* ---- booking form ---- */
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingMode, setBookingMode] = useState<"now" | "scheduled">("scheduled");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNotes, setGuestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState(false);

  const isReserved = RESERVED_ROUTES.has(username?.toLowerCase() ?? "");

  /* ---------------------------------------------------------------- */
  /*  Load host data                                                   */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!username || isReserved) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    async function load() {
      try {
        const slug = username.toLowerCase();

        let usersSnap = await getDocs(
          query(collection(db, "users"), where("username", "==", slug)),
        );
        let matchedBrand: string | null = null;

        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(collection(db, "users"), where("brands", "array-contains", slug)),
          );
          if (!usersSnap.empty) matchedBrand = slug;
        }

        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(collection(db, "users"), where("brandId", "==", slug)),
          );
          if (!usersSnap.empty) matchedBrand = slug;
        }

        if (usersSnap.empty) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        const docData = usersSnap.docs[0].data();
        const profile = { ...docData, uid: usersSnap.docs[0].id } as UserProfile;
        setHostProfile(profile);
        setResolvedBrandId(matchedBrand || profile.brandId || null);

        // Event types — normalise field names
        const etSnap = await getDocs(collection(db, "users", profile.uid, "eventTypes"));
        const ets = etSnap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              ...raw,
              id: raw.id || d.id,
              name: raw.name || raw.title || "",
              active: raw.active ?? raw.isActive ?? false,
              bufferBefore: (raw.bufferBefore as number) || 0,
              bufferAfter: (raw.bufferAfter as number) || 0,
              location: raw.location || "google_meet",
            } as EventType;
          })
          .filter((et) => et.active);
        setEventTypes(ets);

        // Availability
        const avSnap = await getDocs(collection(db, "users", profile.uid, "availability"));
        const avRules = avSnap.docs
          .map((d) => d.data() as AvailabilityRule)
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
        setAvailability(avRules);

        // Existing bookings
        const bookSnap = await getDocs(
          query(collection(db, "bookings"), where("hostUid", "==", profile.uid)),
        );
        const bookings = bookSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking);
        setExistingBookings(bookings);

        // ★ FIX 1: Auto-select the first day that actually has open times
        const today = startOfDay(new Date());
        let firstAvailable: Date | null = null;
        // Pick mid duration for initial check
        const midDuration = ets.length > 0
          ? ets[Math.floor(ets.length / 2)]
          : null;

        for (let i = 0; i < 60; i++) {
          const candidate = addDays(today, i);
          const rule = avRules.find((r) => r.dayOfWeek === candidate.getDay() && r.enabled);
          if (!rule) continue;
          if (midDuration) {
            const slots = computeSlots(candidate, midDuration, avRules, bookings);
            if (slots.some((s) => s.available)) {
              firstAvailable = candidate;
              break;
            }
          } else {
            firstAvailable = candidate;
            break;
          }
        }

        if (firstAvailable) {
          setSelectedDate(firstAvailable);
          // Ensure the week view includes that day
          const dayOfWeek = firstAvailable.getDay();
          // Start week on the Sunday before or on firstAvailable
          setWeekStart(addDays(firstAvailable, -dayOfWeek));
        } else {
          setSelectedDate(today);
        }
      } catch (err) {
        console.error("Failed to load booking page:", err);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [username, isReserved]);

  /* ---------------------------------------------------------------- */
  /*  Derived / computed                                               */
  /* ---------------------------------------------------------------- */

  // Duration tabs from active event types
  const durationTabs = useMemo(() => {
    const durations = [...new Set(eventTypes.map((et) => et.duration))].sort((a, b) => a - b);
    return durations;
  }, [eventTypes]);

  // Auto-select middle or first duration
  useEffect(() => {
    if (durationTabs.length > 0 && selectedDuration === null) {
      const mid = Math.floor(durationTabs.length / 2);
      setSelectedDuration(durationTabs[mid]);
    }
  }, [durationTabs, selectedDuration]);

  // Active event type for selected duration
  const selectedEventType = useMemo(() => {
    return eventTypes.find((et) => et.duration === selectedDuration) || null;
  }, [eventTypes, selectedDuration]);

  // Shortest event type (for "Talk now")
  const shortestEventType = useMemo(() => {
    if (eventTypes.length === 0) return null;
    return eventTypes.reduce((min, et) => (et.duration < min.duration ? et : min), eventTypes[0]);
  }, [eventTypes]);

  // Check if host is free right now, or find next free day
  const freeStatus = useMemo((): { freeNow: boolean; nextFreeDay: string | null } => {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const rule = availability.find((r) => r.dayOfWeek === dayOfWeek && r.enabled);

    if (rule) {
      const [startH, startM] = rule.startTime.split(":").map(Number);
      const [endH, endM] = rule.endTime.split(":").map(Number);
      const ruleStart = setMinutes(setHours(startOfDay(now), startH), startM);
      const ruleEnd = setMinutes(setHours(startOfDay(now), endH), endM);

      if (!isBefore(now, ruleStart) && !isAfter(now, ruleEnd)) {
        const hasCurrentBooking = existingBookings.some((b) => {
          if (b.status === "cancelled") return false;
          const bStart = b.startTime.toDate();
          const bEnd = b.endTime.toDate();
          return isAfter(now, bStart) && isBefore(now, bEnd);
        });
        if (!hasCurrentBooking) {
          return { freeNow: true, nextFreeDay: null };
        }
      }
    }

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    for (let offset = 1; offset <= 7; offset++) {
      const futureDay = (dayOfWeek + offset) % 7;
      const futureRule = availability.find((r) => r.dayOfWeek === futureDay && r.enabled);
      if (futureRule) {
        return { freeNow: false, nextFreeDay: dayNames[futureDay] };
      }
    }

    return { freeNow: false, nextFreeDay: null };
  }, [availability, existingBookings]);

  const isFreeNow = freeStatus.freeNow;

  // Week dates
  const visibleDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  // Does a date have availability rule?
  const dateHasRule = useCallback(
    (date: Date): boolean => {
      if (isBefore(startOfDay(date), startOfDay(new Date()))) return false;
      const rule = availability.find((r) => r.dayOfWeek === date.getDay());
      return !!(rule && rule.enabled);
    },
    [availability],
  );

  // ★ FIX 3: Does a date have actual open time slots?
  const dateHasOpenSlots = useCallback(
    (date: Date): boolean => {
      if (!selectedEventType) return dateHasRule(date);
      if (!dateHasRule(date)) return false;
      const slots = computeSlots(date, selectedEventType, availability, existingBookings);
      return slots.some((s) => s.available);
    },
    [selectedEventType, availability, existingBookings, dateHasRule],
  );

  // All time slots for the selected date+duration
  const displaySlots = useMemo((): DisplaySlot[] => {
    if (!selectedDate || !selectedEventType) return [];
    return computeSlots(selectedDate, selectedEventType, availability, existingBookings);
  }, [selectedDate, selectedEventType, availability, existingBookings]);

  // ★ FIX 2: Next available date + first open time (for the jump button)
  const nextAvailable = useMemo((): { date: Date; time: string } | null => {
    if (!selectedEventType || !selectedDate) return null;
    // If current day has open slots, no need
    if (displaySlots.some((s) => s.available)) return null;

    const today = startOfDay(new Date());
    for (let i = 0; i < 60; i++) {
      const candidate = addDays(today, i);
      if (selectedDate && isSameDay(candidate, selectedDate)) continue;
      const slots = computeSlots(candidate, selectedEventType, availability, existingBookings);
      const firstOpen = slots.find((s) => s.available);
      if (firstOpen) {
        return { date: candidate, time: firstOpen.label };
      }
    }
    return null;
  }, [selectedDate, selectedEventType, availability, existingBookings, displaySlots]);

  // ★ FIX 6: Guest timezone
  const guestTz = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return getTimezoneDisplay(tz);
  }, []);

  // Month label for week nav
  const monthLabel = useMemo(() => {
    const first = visibleDates[0];
    const last = visibleDates[6];
    if (!first || !last) return "";
    if (format(first, "MMMM yyyy") === format(last, "MMMM yyyy")) {
      return format(first, "MMMM yyyy");
    }
    return `${format(first, "MMM")} – ${format(last, "MMM yyyy")}`;
  }, [visibleDates]);

  /* ---------------------------------------------------------------- */
  /*  Handlers                                                         */
  /* ---------------------------------------------------------------- */

  function handleTalkNow() {
    setBookingMode("now");
    setSelectedSlot(null);
    setShowBookingForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 100);
  }

  function handleSelectSlot(slot: DisplaySlot) {
    if (!slot.available) return;
    setSelectedSlot(slot);
    setBookingMode("scheduled");
    setShowBookingForm(true);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 100);
  }

  function handleDurationChange(d: number) {
    setSelectedDuration(d);
    setSelectedSlot(null);
    setShowBookingForm(false);
  }

  function handleDateChange(date: Date) {
    setSelectedDate(date);
    setSelectedSlot(null);
    setShowBookingForm(false);
  }

  function handleJumpToNext() {
    if (!nextAvailable) return;
    const target = nextAvailable.date;
    const dayOfWeek = target.getDay();
    setWeekStart(addDays(target, -dayOfWeek));
    setSelectedDate(target);
    setSelectedSlot(null);
    setShowBookingForm(false);
  }

  function handlePrevWeek() {
    const prev = addDays(weekStart, -7);
    if (!isBefore(prev, startOfDay(new Date()))) {
      setWeekStart(prev);
    } else {
      setWeekStart(startOfDay(new Date()));
    }
  }

  function handleNextWeek() {
    setWeekStart(addDays(weekStart, 7));
  }

  async function handleBook() {
    if (!hostProfile) return;
    const eventType = bookingMode === "now" ? shortestEventType : selectedEventType;
    if (!eventType) return;
    if (!guestName.trim() || !guestEmail.trim()) return;

    setSubmitting(true);
    try {
      const bookingId = nanoid(16);
      const now = Timestamp.now();

      let start: Date;
      let end: Date;

      if (bookingMode === "now") {
        start = getTalkNowStart();
        end = addMinutes(start, eventType.duration);
      } else {
        if (!selectedSlot) return;
        start = selectedSlot.start;
        end = selectedSlot.end;
      }

      await setDoc(doc(db, "bookings", bookingId), {
        id: bookingId,
        hostUid: hostProfile.uid,
        brandId: resolvedBrandId || hostProfile.brandId || null,
        eventTypeId: eventType.id,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        startTime: Timestamp.fromDate(start),
        endTime: Timestamp.fromDate(end),
        status: "confirmed",
        cancelToken: nanoid(32),
        notes: guestNotes.trim() || undefined,
        createdAt: now,
      });

      setBooked(true);
    } catch (err) {
      console.error("Booking failed:", err);
      alert("Failed to book. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Render guards                                                    */
  /* ---------------------------------------------------------------- */

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: GOLD }} />
      </div>
    );
  }

  if (notFound || !hostProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-2" style={{ color: INK }}>404</h1>
          <p style={{ color: HINT }}>This booking page doesn&apos;t exist.</p>
        </div>
      </div>
    );
  }

  const firstName = hostProfile.displayName.split(" ")[0];

  /* ---------------------------------------------------------------- */
  /*  Success state                                                    */
  /* ---------------------------------------------------------------- */

  if (booked) {
    const eventType = bookingMode === "now" ? shortestEventType : selectedEventType;
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
        <div className="w-full max-w-lg">
          <div className="bg-white rounded-3xl shadow-sm overflow-hidden p-8 text-center" style={{ border: `1px solid ${BORDER}` }}>
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-5" />
            <h2 className="text-2xl font-bold mb-2" style={{ color: INK }}>You&apos;re booked!</h2>
            <p className="mb-6" style={{ color: HINT }}>
              A confirmation will be sent to <strong style={{ color: SECONDARY }}>{guestEmail}</strong>
            </p>
            <div className="rounded-2xl p-5 inline-block text-left" style={{ background: "#FDFBF6", border: `1px solid ${BORDER}` }}>
              <p className="font-semibold" style={{ color: INK }}>{eventType?.name}</p>
              <p className="text-sm mt-1" style={{ color: HINT }}>with {hostProfile.displayName}</p>
              {bookingMode === "now" ? (
                <p className="text-sm" style={{ color: HINT }}>Starting in a few minutes</p>
              ) : selectedSlot && selectedDate ? (
                <>
                  <p className="text-sm" style={{ color: HINT }}>
                    {format(selectedDate, "EEEE, MMMM d, yyyy")}
                  </p>
                  <p className="text-sm" style={{ color: HINT }}>
                    {format(selectedSlot.start, "h:mm a")} – {format(selectedSlot.end, "h:mm a")}
                  </p>
                </>
              ) : null}
            </div>
          </div>
          <Footer />
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------- */
  /*  Main layout                                                      */
  /* ---------------------------------------------------------------- */

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
      <div className="w-full max-w-lg">
        {/* ---- Main card ---- */}
        <div className="bg-white rounded-3xl shadow-sm overflow-hidden" style={{ border: `1px solid ${BORDER}` }}>

          {/* ---- Profile header ---- */}
          <div className="px-7 pt-7 pb-5" style={{ borderBottom: `1px solid ${BORDER}` }}>
            <div className="flex items-center gap-4">
              {hostProfile.avatarUrl ? (
                <Image
                  src={hostProfile.avatarUrl}
                  alt={hostProfile.displayName}
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-full object-cover shrink-0"
                  style={{ border: `1px solid ${BORDER}` }}
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold shrink-0"
                  style={{ background: "#E8D5A8", color: "#5C4A1E" }}
                >
                  {getInitials(hostProfile.displayName)}
                </div>
              )}
              <div>
                <h1 className="text-xl font-bold" style={{ color: INK }}>
                  {hostProfile.displayName}
                </h1>
                {hostProfile.bio && (
                  <p className="text-sm mt-0.5" style={{ color: HINT }}>{hostProfile.bio}</p>
                )}
              </div>
            </div>
          </div>

          {/* ---- Body ---- */}
          <div className="px-7 py-6 space-y-5">

            {/* ---- Free-now / next-free banner ---- */}
            {shortestEventType && (
              <div
                className="rounded-2xl px-5 py-4 flex items-center justify-between gap-4"
                style={{ background: isFreeNow ? "#ECFDF5" : "#FFFBEB", border: `1px solid ${isFreeNow ? "#BBF7D0" : "#FDE68A"}` }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-3 h-3 rounded-full mt-1.5 shrink-0"
                    style={{ background: isFreeNow ? "#22C55E" : GOLD }}
                  />
                  <div className="min-w-0">
                    {isFreeNow ? (
                      <>
                        <p className="font-semibold leading-tight" style={{ color: "#14532D" }}>
                          {firstName} is free right now
                        </p>
                        <p className="text-sm mt-0.5" style={{ color: "#166534" }}>
                          Start a {shortestEventType.duration} min video call in about 5 minutes
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold leading-tight" style={{ color: "#78350F" }}>
                          Free on {freeStatus.nextFreeDay || "next available day"}
                        </p>
                        <p className="text-sm mt-0.5" style={{ color: "#92400E" }}>
                          Pick a time below to book with {firstName}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                {isFreeNow && (
                  <button
                    onClick={handleTalkNow}
                    className="text-white px-5 py-2.5 rounded-full text-sm font-semibold transition shrink-0"
                    style={{ background: "#2D3A2D" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#1F291F")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "#2D3A2D")}
                  >
                    Talk now
                  </button>
                )}
              </div>
            )}

            {/* ---- divider ---- */}
            <div className="flex items-center gap-4">
              <div className="flex-1 h-px" style={{ background: BORDER }} />
              <span className="text-sm whitespace-nowrap" style={{ color: MUTED_TEXT }}>
                {isFreeNow ? "or pick a time" : "pick a time"}
              </span>
              <div className="flex-1 h-px" style={{ background: BORDER }} />
            </div>

            {/* ★ FIX 7: Event type info line */}
            {selectedEventType && (
              <div className="flex items-center justify-center gap-2 text-sm" style={{ color: HINT }}>
                <span className="font-medium" style={{ color: SECONDARY }}>{selectedEventType.name}</span>
                <span>·</span>
                <span>{getLocationLabel(selectedEventType)}</span>
              </div>
            )}

            {/* ---- Duration tabs ---- */}
            {durationTabs.length > 1 && (
              <div className="flex justify-center">
                <div className="inline-flex rounded-full p-1 gap-0.5" style={{ border: `1px solid ${BORDER}` }}>
                  {durationTabs.map((d) => (
                    <button
                      key={d}
                      onClick={() => handleDurationChange(d)}
                      className="px-6 py-2 rounded-full text-sm font-medium transition-colors"
                      style={
                        selectedDuration === d
                          ? { background: INK, color: "#FFFFFF" }
                          : { color: HINT }
                      }
                    >
                      {d} min
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ★ FIX 4: Week navigation with month label */}
            <div className="flex items-center justify-between">
              <button
                onClick={handlePrevWeek}
                disabled={isBefore(weekStart, addDays(startOfDay(new Date()), 1))}
                className="p-1.5 rounded-lg transition-colors disabled:opacity-30"
                style={{ border: `1px solid ${BORDER}`, color: SECONDARY }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium" style={{ color: SECONDARY }}>
                {monthLabel}
              </span>
              <button
                onClick={handleNextWeek}
                className="p-1.5 rounded-lg transition-colors"
                style={{ border: `1px solid ${BORDER}`, color: SECONDARY }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* ---- Date row ---- */}
            <div className="grid grid-cols-7 gap-1.5">
              {visibleDates.map((date) => {
                const today = isToday(date);
                const hasOpen = dateHasOpenSlots(date);
                const isSelected = selectedDate ? isSameDay(date, selectedDate) : false;

                return (
                  <button
                    key={date.toISOString()}
                    onClick={() => hasOpen && handleDateChange(date)}
                    disabled={!hasOpen}
                    className="flex flex-col items-center py-2.5 rounded-xl transition-colors relative"
                    style={
                      isSelected
                        ? { background: INK, color: "#FFFFFF", border: `1px solid ${INK}` }
                        : hasOpen
                          ? { border: `1px solid ${BORDER}`, color: SECONDARY, cursor: "pointer" }
                          : { border: `1px solid ${BORDER_MUTED}`, color: MUTED_TEXT, cursor: "default" }
                    }
                  >
                    <span
                      className="text-[11px] leading-tight mb-0.5"
                      style={{ color: isSelected ? "rgba(255,255,255,0.75)" : hasOpen ? HINT : MUTED_TEXT }}
                    >
                      {today ? "Today" : format(date, "EEE")}
                    </span>
                    <span className="font-bold text-base">{format(date, "d")}</span>
                    {/* ★ FIX 3: Gold dot for available days */}
                    {hasOpen && !isSelected && (
                      <div
                        className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full"
                        style={{ background: GOLD }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* ---- Time slots grid ---- */}
            {displaySlots.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {displaySlots.map((slot) => {
                  const isSelected =
                    selectedSlot && slot.start.getTime() === selectedSlot.start.getTime();

                  return (
                    <button
                      key={slot.start.toISOString()}
                      onClick={() => handleSelectSlot(slot)}
                      disabled={!slot.available}
                      className="py-2.5 rounded-xl text-sm font-medium transition-colors"
                      style={
                        isSelected
                          ? { background: INK, color: "#FFFFFF", border: `1px solid ${INK}` }
                          : slot.available
                            ? { border: `1px solid ${BORDER}`, color: SECONDARY, cursor: "pointer" }
                            : { border: `1px solid ${BORDER_MUTED}`, color: MUTED_TEXT, textDecoration: "line-through", cursor: "default" }
                      }
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ★ FIX 2: Empty state with "Next available" jump */}
            {displaySlots.length === 0 && selectedEventType && selectedDate && (
              <div className="text-center py-4">
                <p className="text-sm mb-3" style={{ color: HINT }}>
                  No availability on {format(selectedDate, "EEEE")}.
                </p>
                {nextAvailable && (
                  <button
                    onClick={handleJumpToNext}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-colors"
                    style={{ background: INK, color: "#FFFFFF" }}
                  >
                    Next available: {format(nextAvailable.date, "EEE, MMM d")} at {nextAvailable.time}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* ★ FIX 6: Guest timezone */}
            <p className="text-sm" style={{ color: HINT }}>
              Times in {guestTz.city}
              {guestTz.abbr ? ` (${guestTz.abbr})` : ""}.
            </p>

            {/* ---- Booking form (inline) ---- */}
            {showBookingForm && (
              <div
                ref={formRef}
                className="rounded-2xl p-6 space-y-4"
                style={{ border: `1px solid ${BORDER}` }}
              >
                {/* header */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-bold text-lg leading-tight" style={{ color: INK }}>
                    {bookingMode === "now"
                      ? `Now · ${shortestEventType?.duration || 15} min with ${firstName}`
                      : selectedSlot
                        ? `${selectedSlot.label} · ${selectedEventType?.duration || 30} min with ${firstName}`
                        : `Book with ${firstName}`}
                  </h3>
                  <span
                    className="text-xs font-semibold px-3 py-1 rounded-full shrink-0"
                    style={{ background: INK, color: "#FFFFFF" }}
                  >
                    {getLocationLabel(
                      bookingMode === "now"
                        ? shortestEventType || eventTypes[0]
                        : selectedEventType || eventTypes[0],
                    )}
                  </span>
                </div>

                {/* name */}
                <div>
                  <label className="block text-sm font-medium mb-1.5" style={{ color: INK }}>
                    Your name
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Jane Smith"
                    className="w-full rounded-xl px-4 py-3 bg-white focus:outline-none focus:ring-2 transition"
                    style={{ border: `1px solid ${BORDER}`, color: INK, ["--tw-ring-color" as string]: `${GOLD}66` }}
                  />
                </div>

                {/* email */}
                <div>
                  <label className="block text-sm font-medium mb-1.5" style={{ color: INK }}>
                    Email
                  </label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="jane@company.com"
                    className="w-full rounded-xl px-4 py-3 bg-white focus:outline-none focus:ring-2 transition"
                    style={{ border: `1px solid ${BORDER}`, color: INK, ["--tw-ring-color" as string]: `${GOLD}66` }}
                  />
                </div>

                {/* submit */}
                <button
                  onClick={() => void handleBook()}
                  disabled={submitting || !guestName.trim() || !guestEmail.trim()}
                  className="w-full text-white py-3.5 rounded-full font-semibold transition disabled:opacity-40 flex items-center justify-center gap-2"
                  style={{ background: INK }}
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {bookingMode === "now" ? "Start the call" : "Confirm booking"}
                </button>

                <p className="text-center text-xs" style={{ color: HINT }}>
                  No account needed. You&apos;ll get an invite and a reminder.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ---- SlotIt footer ---- */}
        <Footer />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Footer                                                             */
/* ------------------------------------------------------------------ */

function Footer() {
  return (
    <div className="text-center mt-6 mb-4">
      <a href="/" className="inline-flex items-center gap-2 text-sm transition-colors group" style={{ color: HINT }}>
        {/* SlotIt mark (inline SVG, matches /mark-light.svg) */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 64 64"
          aria-label="SlotIt"
          className="shrink-0"
        >
          <rect x="8" y="12" width="48" height="44" rx="9" fill="none" stroke={INK} strokeWidth="3.5" />
          <path d="M8 24 H56 M22 6 V16 M42 6 V16" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <rect x="16" y="29" width="32" height="6" rx="3" fill="none" stroke={INK} strokeWidth="2" opacity="0.4" />
          <rect x="16" y="38" width="32" height="7" rx="3.5" fill={GOLD_DARK} />
          <rect x="16" y="48" width="32" height="2" rx="1" fill={INK} opacity="0.4" />
        </svg>
        <span>
          Scheduled with{" "}
          <span className="font-semibold" style={{ color: INK }}>Slot</span>
          <span className="font-semibold" style={{ color: GOLD_DARK }}>It</span>
        </span>
      </a>
    </div>
  );
}
