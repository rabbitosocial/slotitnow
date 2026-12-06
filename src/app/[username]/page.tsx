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
import { Loader2, CheckCircle2 } from "lucide-react";
import { nanoid } from "nanoid";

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
    case "google_meet":
      return "Video";
    case "phone":
      return "Phone";
    case "in_person":
      return "In Person";
    default:
      return et.customLocation || "Video";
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

/* ------------------------------------------------------------------ */
/*  Root export                                                        */
/* ------------------------------------------------------------------ */

export default function PublicBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F2E6] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#D9A04F]" />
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
  const [selectedDate, setSelectedDate] = useState<Date>(startOfDay(new Date()));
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

        // 1. username match
        let usersSnap = await getDocs(
          query(collection(db, "users"), where("username", "==", slug)),
        );
        let matchedBrand: string | null = null;

        // 2. brands array
        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(collection(db, "users"), where("brands", "array-contains", slug)),
          );
          if (!usersSnap.empty) matchedBrand = slug;
        }

        // 3. brandId field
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

        // Event types — normalise field names (app may store title/isActive)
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
        setAvailability(
          avSnap.docs
            .map((d) => d.data() as AvailabilityRule)
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek),
        );

        // Existing bookings (for conflict detection)
        const bookSnap = await getDocs(
          query(collection(db, "bookings"), where("hostUid", "==", profile.uid)),
        );
        setExistingBookings(
          bookSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking),
        );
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
      // Pick the middle tab (like 30 min in [15,30,45]), or the first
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

    // Check if free right now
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

    // Not free now — find next available day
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

  // Does a date have availability?
  const dateHasSlots = useCallback(
    (date: Date): boolean => {
      if (isBefore(startOfDay(date), startOfDay(new Date()))) return false;
      const rule = availability.find((r) => r.dayOfWeek === date.getDay());
      return !!(rule && rule.enabled);
    },
    [availability],
  );

  // All time slots for the selected date+duration (available & unavailable)
  const displaySlots = useMemo((): DisplaySlot[] => {
    if (!selectedDate || !selectedEventType) return [];

    const rule = availability.find((r) => r.dayOfWeek === selectedDate.getDay());
    if (!rule || !rule.enabled) return [];

    const [startH, startM] = rule.startTime.split(":").map(Number);
    const [endH, endM] = rule.endTime.split(":").map(Number);

    const dayStart = setMinutes(setHours(selectedDate, startH), startM);
    const dayEnd = setMinutes(setHours(selectedDate, endH), endM);
    const duration = selectedEventType.duration;
    const buffer = selectedEventType.bufferAfter || 0;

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
  }, [selectedDate, selectedEventType, availability, existingBookings]);

  // Timezone display
  const tzDisplay = useMemo(() => {
    const tz = hostProfile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    return getTimezoneDisplay(tz);
  }, [hostProfile]);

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
      <div className="min-h-screen bg-[#F8F2E6] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#D9A04F]" />
      </div>
    );
  }

  if (notFound || !hostProfile) {
    return (
      <div className="min-h-screen bg-[#F8F2E6] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">404</h1>
          <p className="text-gray-500">This booking page doesn&apos;t exist.</p>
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
      <div className="min-h-screen bg-[#F8F2E6] flex items-center justify-center p-4">
        <div className="w-full max-w-lg">
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden p-8 text-center">
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-5" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">You&apos;re booked!</h2>
            <p className="text-gray-500 mb-6">
              A confirmation will be sent to <strong>{guestEmail}</strong>
            </p>
            <div className="bg-[#FDFBF6] border border-[#E8E0C8] rounded-2xl p-5 inline-block text-left">
              <p className="font-semibold text-gray-900">{eventType?.name}</p>
              <p className="text-sm text-gray-500 mt-1">with {hostProfile.displayName}</p>
              {bookingMode === "now" ? (
                <p className="text-sm text-gray-500">Starting in a few minutes</p>
              ) : selectedSlot && selectedDate ? (
                <>
                  <p className="text-sm text-gray-500">
                    {format(selectedDate, "EEEE, MMMM d, yyyy")}
                  </p>
                  <p className="text-sm text-gray-500">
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
    <div className="min-h-screen bg-[#F8F2E6] flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* ---- Main card ---- */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">

          {/* ---- Profile header ---- */}
          <div className="px-7 pt-7 pb-5 border-b border-gray-100">
            <div className="flex items-center gap-4">
              {hostProfile.avatarUrl ? (
                <Image
                  src={hostProfile.avatarUrl}
                  alt={hostProfile.displayName}
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-full object-cover border border-gray-100 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[#E8D5A8] flex items-center justify-center text-[#5C4A1E] text-xl font-bold shrink-0">
                  {getInitials(hostProfile.displayName)}
                </div>
              )}
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {hostProfile.displayName}
                </h1>
                {hostProfile.bio && (
                  <p className="text-gray-500 text-sm mt-0.5">{hostProfile.bio}</p>
                )}
              </div>
            </div>
          </div>

          {/* ---- Body ---- */}
          <div className="px-7 py-6 space-y-6">

            {/* ---- Free-now / next-free banner ---- */}
            {shortestEventType && (
              <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                    isFreeNow ? "bg-green-500" : "bg-amber-400"
                  }`} />
                  <div className="min-w-0">
                    {isFreeNow ? (
                      <>
                        <p className="font-semibold text-green-900 leading-tight">
                          {firstName} is free right now
                        </p>
                        <p className="text-sm text-green-700 mt-0.5">
                          Start a {shortestEventType.duration} min video call in about 5 minutes
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-green-900 leading-tight">
                          Free on {freeStatus.nextFreeDay || "next available day"}
                        </p>
                        <p className="text-sm text-green-700 mt-0.5">
                          Pick a time below to book with {firstName}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                {isFreeNow && (
                  <button
                    onClick={handleTalkNow}
                    className="bg-[#2D3A2D] text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-[#1F291F] transition shrink-0"
                  >
                    Talk now
                  </button>
                )}
              </div>
            )}

            {/* ---- "or pick a time" divider ---- */}
            <div className="flex items-center gap-4">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-sm text-gray-400 whitespace-nowrap">{isFreeNow ? "or pick a time" : "pick a time"}</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* ---- Duration tabs ---- */}
            {durationTabs.length > 1 && (
              <div className="flex justify-center">
                <div className="inline-flex border border-[#D4C9A8] rounded-full p-1 gap-0.5">
                  {durationTabs.map((d) => (
                    <button
                      key={d}
                      onClick={() => handleDurationChange(d)}
                      className={`px-6 py-2 rounded-full text-sm font-medium transition-colors ${
                        selectedDuration === d
                          ? "bg-gray-900 text-white shadow-sm"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      {d} min
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ---- Date row ---- */}
            <div className="grid grid-cols-7 gap-1.5">
              {visibleDates.map((date) => {
                const today = isToday(date);
                const weekend = isWeekend(date);
                const hasSlots = dateHasSlots(date);
                const isSelected = isSameDay(date, selectedDate);

                return (
                  <button
                    key={date.toISOString()}
                    onClick={() => hasSlots && handleDateChange(date)}
                    disabled={!hasSlots}
                    className={`flex flex-col items-center py-2.5 rounded-xl border transition-colors ${
                      isSelected
                        ? "bg-gray-900 text-white border-gray-900"
                        : weekend || !hasSlots
                          ? "border-[#E8E0C8] text-[#C0B088] cursor-default"
                          : "border-[#D4C9A8] text-gray-700 hover:border-gray-400 cursor-pointer"
                    }`}
                  >
                    <span
                      className={`text-[11px] leading-tight mb-0.5 ${
                        isSelected ? "text-white/80" : weekend || !hasSlots ? "text-[#C0B088]" : "text-gray-400"
                      }`}
                    >
                      {today ? "Today" : format(date, "EEE")}
                    </span>
                    <span className="font-bold text-base">{format(date, "d")}</span>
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
                      className={`py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                        isSelected
                          ? "bg-gray-900 text-white border-gray-900"
                          : slot.available
                            ? "border-[#D4C9A8] text-gray-700 hover:border-gray-500 cursor-pointer"
                            : "border-[#E8E0C8] text-[#C0B088] line-through cursor-default"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* no-availability notice */}
            {displaySlots.length === 0 && selectedEventType && (
              <p className="text-center text-gray-400 text-sm py-6">
                No availability on this day.
              </p>
            )}

            {/* ---- Timezone ---- */}
            <p className="text-sm text-gray-500">
              Times in {tzDisplay.city}
              {tzDisplay.abbr ? ` (${tzDisplay.abbr})` : ""}.
            </p>

            {/* ---- Booking form (inline) ---- */}
            {showBookingForm && (
              <div
                ref={formRef}
                className="border border-gray-200 rounded-2xl p-6 space-y-4 animate-in fade-in slide-in-from-bottom-2"
              >
                {/* header */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-bold text-lg text-gray-900 leading-tight">
                    {bookingMode === "now"
                      ? `Now · ${shortestEventType?.duration || 15} min with ${firstName}`
                      : selectedSlot
                        ? `${selectedSlot.label} · ${selectedEventType?.duration || 30} min with ${firstName}`
                        : `Book with ${firstName}`}
                  </h3>
                  <span className="bg-gray-900 text-white text-xs font-semibold px-3 py-1 rounded-full shrink-0">
                    {getLocationLabel(
                      bookingMode === "now"
                        ? shortestEventType || eventTypes[0]
                        : selectedEventType || eventTypes[0],
                    )}
                  </span>
                </div>

                {/* name */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-1.5">
                    Your name
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Jane Smith"
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder:text-gray-400 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9A04F]/40 focus:border-[#D9A04F] transition"
                  />
                </div>

                {/* email */}
                <div>
                  <label className="block text-sm font-medium text-gray-900 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="jane@company.com"
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder:text-gray-400 bg-white focus:outline-none focus:ring-2 focus:ring-[#D9A04F]/40 focus:border-[#D9A04F] transition"
                  />
                </div>

                {/* submit */}
                <button
                  onClick={() => void handleBook()}
                  disabled={submitting || !guestName.trim() || !guestEmail.trim()}
                  className="w-full bg-gray-900 text-white py-3.5 rounded-full font-semibold hover:bg-gray-800 transition disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {bookingMode === "now" ? "Start the call" : "Confirm booking"}
                </button>

                <p className="text-center text-xs text-gray-400">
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
      <p className="text-sm text-gray-400 inline-flex items-center gap-1.5">
        <span className="text-base">📅</span>
        Scheduled with{" "}
        <a href="/" className="font-semibold text-gray-600 hover:text-gray-900 transition-colors">
          SlotIt
        </a>
      </p>
    </div>
  );
}
