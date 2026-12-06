"use client";

import { Suspense, useEffect, useState, useMemo, useCallback } from "react";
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
} from "date-fns";
import {
  Loader2,
  Clock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  CheckCircle2,
  Calendar as CalendarIcon,
} from "lucide-react";
import { nanoid } from "nanoid";

// Reserved route names that must NOT be treated as usernames.
const RESERVED_ROUTES = new Set([
  "calendar",
  "events",
  "settings",
  "availability",
  "billing",
  "overview",
  "login",
  "signup",
  "pricing",
  "api",
  "admin",
]);

type BookingStep = "pick-event" | "pick-date" | "pick-time" | "confirm" | "done";

interface TimeSlot {
  start: Date;
  end: Date;
  label: string;
}

export default function PublicBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <BookingPageContent />
    </Suspense>
  );
}

function BookingPageContent() {
  const { username } = useParams<{ username: string }>();

  const [loading, setLoading] = useState(true);
  const [hostProfile, setHostProfile] = useState<UserProfile | null>(null);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [availability, setAvailability] = useState<AvailabilityRule[]>([]);
  const [existingBookings, setExistingBookings] = useState<Booking[]>([]);
  const [notFound, setNotFound] = useState(false);
  /** The brand this booking page is for (may differ from the user's primary brandId) */
  const [resolvedBrandId, setResolvedBrandId] = useState<string | null>(null);

  // Booking flow state
  const [step, setStep] = useState<BookingStep>("pick-event");
  const [selectedEvent, setSelectedEvent] = useState<EventType | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNotes, setGuestNotes] = useState("");
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);

  // Date navigation for the date picker
  const [weekStart, setWeekStart] = useState(() => startOfDay(new Date()));

  // Check reserved route
  const isReserved = RESERVED_ROUTES.has(username?.toLowerCase() ?? "");

  // Load host profile + event types + availability + bookings
  useEffect(() => {
    if (!username || isReserved) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    async function load() {
      try {
        const slug = username.toLowerCase();

        // 1. Try exact username match
        let usersSnap = await getDocs(
          query(collection(db, "users"), where("username", "==", slug))
        );

        let matchedBrand: string | null = null;

        // 2. If no username match, try brand match (brands array contains this slug)
        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(
              collection(db, "users"),
              where("brands", "array-contains", slug)
            )
          );
          if (!usersSnap.empty) {
            matchedBrand = slug;
          }
        }

        // 3. Still nothing — try brandId field
        if (usersSnap.empty) {
          usersSnap = await getDocs(
            query(collection(db, "users"), where("brandId", "==", slug))
          );
          if (!usersSnap.empty) {
            matchedBrand = slug;
          }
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

        // Load event types
        const etSnap = await getDocs(
          collection(db, "users", profile.uid, "eventTypes")
        );
        const ets = etSnap.docs
          .map((d) => d.data() as EventType)
          .filter((et) => et.active);
        setEventTypes(ets);

        // Load availability
        const avSnap = await getDocs(
          collection(db, "users", profile.uid, "availability")
        );
        setAvailability(
          avSnap.docs
            .map((d) => d.data() as AvailabilityRule)
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
        );

        // Load existing bookings (to check conflicts)
        const bookQ = query(
          collection(db, "bookings"),
          where("hostUid", "==", profile.uid)
        );
        const bookSnap = await getDocs(bookQ);
        setExistingBookings(
          bookSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as Booking)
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

  // Compute available dates (next 14 days visible)
  const visibleDates = useMemo(() => {
    const dates: Date[] = [];
    for (let i = 0; i < 7; i++) {
      dates.push(addDays(weekStart, i));
    }
    return dates;
  }, [weekStart]);

  // Check if a date has available slots
  const dateHasSlots = useCallback(
    (date: Date): boolean => {
      const dayOfWeek = date.getDay();
      const rule = availability.find((r) => r.dayOfWeek === dayOfWeek);
      if (!rule || !rule.enabled) return false;
      // Don't show past dates
      if (isBefore(startOfDay(date), startOfDay(new Date()))) return false;
      return true;
    },
    [availability]
  );

  // Compute time slots for a given date and event type
  const timeSlots = useMemo((): TimeSlot[] => {
    if (!selectedDate || !selectedEvent) return [];

    const dayOfWeek = selectedDate.getDay();
    const rule = availability.find((r) => r.dayOfWeek === dayOfWeek);
    if (!rule || !rule.enabled) return [];

    const [startH, startM] = rule.startTime.split(":").map(Number);
    const [endH, endM] = rule.endTime.split(":").map(Number);

    const dayStart = setMinutes(setHours(selectedDate, startH), startM);
    const dayEnd = setMinutes(setHours(selectedDate, endH), endM);
    const duration = selectedEvent.duration;
    const buffer = selectedEvent.bufferAfter || 0;

    const slots: TimeSlot[] = [];
    let cursor = dayStart;

    while (isBefore(addMinutes(cursor, duration), dayEnd) || isSameDay(addMinutes(cursor, duration), dayEnd) && addMinutes(cursor, duration).getTime() <= dayEnd.getTime()) {
      const slotEnd = addMinutes(cursor, duration);

      // Check if slot is in the past
      if (isAfter(cursor, new Date()) || isSameDay(cursor, new Date()) && isAfter(cursor, new Date())) {
        // Check for conflicts with existing bookings
        const hasConflict = existingBookings.some((b) => {
          if (b.status === "cancelled") return false;
          const bStart = b.startTime.toDate();
          const bEnd = b.endTime.toDate();
          return isBefore(cursor, bEnd) && isAfter(slotEnd, bStart);
        });

        if (!hasConflict) {
          slots.push({
            start: cursor,
            end: slotEnd,
            label: format(cursor, "h:mm a"),
          });
        }
      }

      cursor = addMinutes(cursor, duration + buffer);
    }

    return slots;
  }, [selectedDate, selectedEvent, availability, existingBookings]);

  // Book the slot
  async function handleBook() {
    if (!hostProfile || !selectedEvent || !selectedSlot || !guestName.trim() || !guestEmail.trim()) {
      return;
    }

    setBooking(true);
    try {
      const bookingId = nanoid(16);
      const now = Timestamp.now();

      await setDoc(doc(db, "bookings", bookingId), {
        id: bookingId,
        hostUid: hostProfile.uid,
        brandId: resolvedBrandId || hostProfile.brandId || null,
        eventTypeId: selectedEvent.id,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        startTime: Timestamp.fromDate(selectedSlot.start),
        endTime: Timestamp.fromDate(selectedSlot.end),
        status: "confirmed",
        cancelToken: nanoid(32),
        notes: guestNotes.trim() || undefined,
        createdAt: now,
      });

      setBooked(true);
      setStep("done");
    } catch (err) {
      console.error("Booking failed:", err);
      alert("Failed to book. Please try again.");
    } finally {
      setBooking(false);
    }
  }

  // --- RENDERING ---

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-2">404</h1>
          <p className="text-muted-foreground">This booking page doesn&apos;t exist.</p>
        </div>
      </div>
    );
  }

  if (!hostProfile) return null;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12">
        {/* Profile Header */}
        <div className="text-center mb-8">
          {hostProfile.avatarUrl ? (
            <Image
              src={hostProfile.avatarUrl}
              alt={hostProfile.displayName}
              width={96}
              height={96}
              className="w-24 h-24 rounded-full object-cover mx-auto mb-4 border-2 border-border"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center text-primary text-3xl font-bold mx-auto mb-4 border-2 border-border">
              {hostProfile.displayName?.[0]?.toUpperCase() || "?"}
            </div>
          )}
          <h1 className="text-2xl font-bold">{hostProfile.displayName}</h1>
          {hostProfile.bio && (
            <p className="text-muted-foreground mt-2 max-w-md mx-auto">
              {hostProfile.bio}
            </p>
          )}
        </div>

        {/* Booking Flow */}
        {step === "pick-event" && (
          <div className="space-y-3">
            {eventTypes.length === 0 ? (
              <div className="text-center text-muted-foreground py-12">
                <CalendarIcon className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p>No meeting types available yet.</p>
              </div>
            ) : (
              eventTypes.map((et) => (
                <button
                  key={et.id}
                  onClick={() => {
                    setSelectedEvent(et);
                    setStep("pick-date");
                  }}
                  className="w-full text-left bg-card border border-border rounded-xl p-5 hover:border-primary/50 transition group"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className="w-1.5 h-12 rounded-full shrink-0 mt-0.5"
                      style={{ backgroundColor: et.color || "#E39C43" }}
                    />
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg group-hover:text-primary transition">
                        {et.name}
                      </h3>
                      {et.description && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {et.description}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {et.duration} min
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {et.location === "google_meet"
                            ? "Google Meet"
                            : et.location === "phone"
                            ? "Phone"
                            : et.location === "in_person"
                            ? "In Person"
                            : et.customLocation || "Custom"}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition mt-3" />
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {step === "pick-date" && selectedEvent && (
          <div>
            {/* Back + event name */}
            <button
              onClick={() => {
                setStep("pick-event");
                setSelectedEvent(null);
                setSelectedDate(null);
              }}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition mb-4"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>

            <div className="bg-card border border-border rounded-xl p-5 mb-4">
              <div className="flex items-center gap-3 mb-1">
                <div
                  className="w-1 h-6 rounded-full"
                  style={{ backgroundColor: selectedEvent.color || "#E39C43" }}
                />
                <h3 className="font-semibold">{selectedEvent.name}</h3>
              </div>
              <p className="text-sm text-muted-foreground ml-4">
                {selectedEvent.duration} min
              </p>
            </div>

            <h3 className="font-semibold mb-3">Select a date</h3>

            {/* Week navigation */}
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={() => setWeekStart((d) => addDays(d, -7))}
                disabled={isBefore(weekStart, startOfDay(new Date()))}
                className="p-1.5 border border-border rounded-lg hover:bg-muted transition disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium">
                {format(weekStart, "MMM d")} – {format(addDays(weekStart, 6), "MMM d, yyyy")}
              </span>
              <button
                onClick={() => setWeekStart((d) => addDays(d, 7))}
                className="p-1.5 border border-border rounded-lg hover:bg-muted transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Date grid */}
            <div className="grid grid-cols-7 gap-2">
              {visibleDates.map((date) => {
                const hasSlots = dateHasSlots(date);
                const isToday = isSameDay(date, new Date());
                const isSelected = selectedDate && isSameDay(date, selectedDate);
                return (
                  <button
                    key={date.toISOString()}
                    onClick={() => {
                      if (hasSlots) {
                        setSelectedDate(date);
                        setStep("pick-time");
                      }
                    }}
                    disabled={!hasSlots}
                    className={`flex flex-col items-center py-3 rounded-lg border transition text-sm ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary"
                        : hasSlots
                        ? "border-border hover:border-primary/50 hover:bg-muted"
                        : "border-border opacity-30 cursor-not-allowed"
                    }`}
                  >
                    <span className="text-xs text-muted-foreground mb-1">
                      {format(date, "EEE")}
                    </span>
                    <span className={`font-medium ${isToday ? "text-primary" : ""}`}>
                      {format(date, "d")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === "pick-time" && selectedEvent && selectedDate && (
          <div>
            <button
              onClick={() => {
                setStep("pick-date");
                setSelectedDate(null);
                setSelectedSlot(null);
              }}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition mb-4"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>

            <div className="bg-card border border-border rounded-xl p-5 mb-4">
              <h3 className="font-semibold">{selectedEvent.name}</h3>
              <p className="text-sm text-muted-foreground">
                {format(selectedDate, "EEEE, MMMM d, yyyy")} · {selectedEvent.duration} min
              </p>
            </div>

            <h3 className="font-semibold mb-3">Select a time</h3>

            {timeSlots.length === 0 ? (
              <p className="text-muted-foreground text-sm py-8 text-center">
                No available times on this date. Try another date.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {timeSlots.map((slot) => {
                  const isSelected =
                    selectedSlot && slot.start.getTime() === selectedSlot.start.getTime();
                  return (
                    <button
                      key={slot.start.toISOString()}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setStep("confirm");
                      }}
                      className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition ${
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary"
                          : "border-border hover:border-primary/50 hover:bg-muted"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === "confirm" && selectedEvent && selectedDate && selectedSlot && (
          <div>
            <button
              onClick={() => {
                setStep("pick-time");
                setSelectedSlot(null);
              }}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition mb-4"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>

            <div className="bg-card border border-border rounded-xl p-5 mb-6">
              <h3 className="font-semibold">{selectedEvent.name}</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {format(selectedDate, "EEEE, MMMM d, yyyy")}
              </p>
              <p className="text-sm text-muted-foreground">
                {format(selectedSlot.start, "h:mm a")} – {format(selectedSlot.end, "h:mm a")}{" "}
                ({Intl.DateTimeFormat().resolvedOptions().timeZone})
              </p>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h3 className="font-semibold">Your details</h3>
              <div>
                <label className="block text-sm font-medium mb-1.5">Name *</label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your name"
                  className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Email *</label>
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5">Notes (optional)</label>
                <textarea
                  value={guestNotes}
                  onChange={(e) => setGuestNotes(e.target.value)}
                  placeholder="Anything you'd like to share"
                  rows={3}
                  className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                />
              </div>
              <button
                onClick={() => void handleBook()}
                disabled={booking || !guestName.trim() || !guestEmail.trim()}
                className="w-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 py-3 rounded-lg font-medium transition flex items-center justify-center gap-2"
              >
                {booking && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm Booking
              </button>
            </div>
          </div>
        )}

        {step === "done" && booked && selectedEvent && selectedSlot && (
          <div className="text-center py-8">
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold mb-2">You&apos;re booked!</h2>
            <p className="text-muted-foreground mb-4">
              A confirmation will be sent to <strong>{guestEmail}</strong>
            </p>
            <div className="bg-card border border-border rounded-xl p-5 inline-block text-left">
              <p className="font-semibold">{selectedEvent.name}</p>
              <p className="text-sm text-muted-foreground mt-1">
                with {hostProfile?.displayName}
              </p>
              <p className="text-sm text-muted-foreground">
                {selectedDate && format(selectedDate, "EEEE, MMMM d, yyyy")}
              </p>
              <p className="text-sm text-muted-foreground">
                {format(selectedSlot.start, "h:mm a")} – {format(selectedSlot.end, "h:mm a")}
              </p>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-12 text-xs text-muted-foreground">
          Powered by{" "}
          <a href="/" className="text-primary hover:underline">
            SlotIt
          </a>
        </div>
      </div>
    </div>
  );
}
