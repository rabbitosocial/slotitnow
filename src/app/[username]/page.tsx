"use client";

import { Suspense, useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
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
} from "date-fns";
import { Loader2, ChevronLeft, ChevronRight, Check, Globe, Calendar, Video } from "lucide-react";
import { nanoid } from "nanoid";

/** Helper: wrap ISO date strings as Booking-compatible objects with toDate() */
function wrapTimestamp(val: string | { toDate: () => Date }): { toDate: () => Date } {
  if (typeof val === "string") return { toDate: () => new Date(val) };
  return val;
}

/* ------------------------------------------------------------------ */
/*  Brand tokens                                                       */
/*  Black = selected/primary action                                    */
/*  Amber = available/booked (dots, summary tile, "It", focus ring)    */
/*  Green = free right now (Now mode only)                             */
/*  Red = errors only                                                  */
/*  Everything else = neutral cream/white/tan/brown                    */
/* ------------------------------------------------------------------ */

const INK = "#1B1B1B";
const SECONDARY = "#4A3F35";
const HINT = "#6B5A4A";
const AMBER = "#B47A26";
const AMBER_DEEP = "#8F5E14";
const GREEN = "#1F9D6B";
const GREEN_BG = "#E9F7EF";
const GREEN_DARK = "#11603F";
const RED = "#C2271B";
const BORDER = "#EBDDC0";
const BORDER_LIGHT = "#F3E8D2";
const DISABLED_TEXT = "#C9BBA5";
const PAGE_BG = "#FFF7E6";
const AVATAR_BG = "#F6D38F";

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const RESERVED = new Set([
  "calendar", "events", "settings", "availability", "billing",
  "overview", "login", "signup", "pricing", "api", "admin",
]);

const COMMON_TZ = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Toronto", "America/Vancouver", "America/Anchorage", "Pacific/Honolulu",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Amsterdam",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Asia/Shanghai",
  "Australia/Sydney", "Pacific/Auckland",
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function fmtTime(d: Date): string {
  return format(d, "h:mm a").toLowerCase();
}

function tzCity(tz: string): string {
  return tz.split("/").pop()?.replace(/_/g, " ") || tz;
}

function tzAbbr(tz: string): string {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date());
    return p.find((x) => x.type === "timeZoneName")?.value || "";
  } catch { return ""; }
}

function locLabel(et: EventType): string {
  switch (et.location) {
    case "google_meet": return "Video";
    case "phone": return "Phone";
    case "in_person": return "In Person";
    default: return (et as unknown as Record<string,unknown>).customLocation as string || "Video";
  }
}

/** Strip duration prefixes: "30 Minute Meeting" → "Meeting" */
function cleanName(n: string): string {
  const s = n.replace(/^\d+[\s-]*(minute|min(ute)?s?)[\s-]*/i, "").trim();
  return s || n;
}

function talkNowStart(): Date {
  const t = addMinutes(new Date(), 5);
  const r = new Date(t);
  r.setMinutes(Math.ceil(t.getMinutes() / 5) * 5, 0, 0);
  return r;
}

interface Slot { start: Date; end: Date; label: string; status: 'available' | 'busy'; }
interface BusyInterval { start: Date; end: Date; }

function openSlots(
  date: Date, et: EventType, avail: AvailabilityRule[], bookings: Booking[],
  busyTimes: BusyInterval[] = [],
): Slot[] {
  const rule = avail.find((r) => r.dayOfWeek === date.getDay() && r.enabled);
  if (!rule) return [];
  const [sH, sM] = rule.startTime.split(":").map(Number);
  const [eH, eM] = rule.endTime.split(":").map(Number);
  let cursor = setMinutes(setHours(date, sH), sM);
  const dayEnd = setMinutes(setHours(date, eH), eM);
  // Snap to clean 15-min boundary
  const cm = cursor.getMinutes();
  if (cm % 15 !== 0) cursor = setMinutes(cursor, Math.ceil(cm / 15) * 15);
  const dur = et.duration;
  const step = dur <= 15 ? 15 : 30;
  const bufA = et.bufferAfter || 0;
  const bufB = et.bufferBefore || 0;
  const slots: Slot[] = [];
  while (addMinutes(cursor, dur).getTime() <= dayEnd.getTime()) {
    const end = addMinutes(cursor, dur);
    const past = isBefore(cursor, new Date());
    const conflict = bookings.some((b) => {
      if (b.status === "cancelled") return false;
      const bs = addMinutes(b.startTime.toDate(), -bufB);
      const be = addMinutes(b.endTime.toDate(), bufA);
      return isBefore(cursor, be) && isAfter(end, bs);
    });
    // Also check Google Calendar busy times
    const calBusy = busyTimes.some((bt) =>
      isBefore(cursor, bt.end) && isAfter(end, bt.start)
    );
    if (!past) {
      const status: 'available' | 'busy' = (conflict || calBusy) ? 'busy' : 'available';
      slots.push({ start: cursor, end, label: fmtTime(cursor), status });
    }
    cursor = addMinutes(cursor, step);
  }
  return slots;
}

/* ------------------------------------------------------------------ */
/*  Root                                                               */
/* ------------------------------------------------------------------ */

export default function PublicBookingPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: AMBER }} />
      </div>
    }>
      <Inner />
    </Suspense>
  );
}

/* ------------------------------------------------------------------ */
/*  Inner                                                              */
/* ------------------------------------------------------------------ */

type Step = "pick" | "details" | "booked";

function Inner() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const nameRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  /* ---- data ---- */
  const [loading, setLoading] = useState(true);
  const [host, setHost] = useState<UserProfile | null>(null);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [avail, setAvail] = useState<AvailabilityRule[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [busyTimes, setBusyTimes] = useState<BusyInterval[]>([]);
  const [brand, setBrand] = useState<{
    name?: string; logo?: string;
    primaryColor?: string; secondaryColor?: string; accentColor?: string;
    signatureName?: string; signatureTitle?: string;
    website?: string; websiteUrl?: string; url?: string;
  } | null>(null);

  /* ---- ui ---- */
  const [step, setStep] = useState<Step>("pick");
  const [selDuration, setSelDuration] = useState<number | null>(null);
  const [selDate, setSelDate] = useState<Date | null>(null);
  const [selSlot, setSelSlot] = useState<Slot | null>(null);
  const [hovSlot, setHovSlot] = useState<number | null>(null);
  const [weekStart, setWeekStart] = useState(() => startOfDay(new Date()));
  const [mode, setMode] = useState<"scheduled" | "now">("scheduled");

  /* ---- tz ---- */
  const [tz, setTz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [showTz, setShowTz] = useState(false);
  const [tzSearch, setTzSearch] = useState("");

  /* ---- form ---- */
  const [gName, setGName] = useState("");
  const [gEmail, setGEmail] = useState("");
  const [gNote, setGNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [errField, setErrField] = useState<"name" | "email" | null>(null);
  const [slotTaken, setSlotTaken] = useState(false);
  const [meetLink, setMeetLink] = useState<string | null>(null);

  /* ---------------------------------------------------------------- */
  /*  Load                                                             */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!username || RESERVED.has(username.toLowerCase())) { setNotFound(true); setLoading(false); return; }
    (async () => {
      try {
        const slug = username.toLowerCase();
        // Fetch all public data via single API call
        const pubRes = await fetch(`/api/meetings/public?slug=${encodeURIComponent(slug)}`);
        if (!pubRes.ok) { setNotFound(true); setLoading(false); return; }
        const pubData = await pubRes.json();

        const profile = pubData.profile as UserProfile;
        setHost(profile);
        const resolvedBrandId = pubData.brandId || pubData.matchedBrand || profile.brandId || slug;
        setBrandId(resolvedBrandId);

        // Fetch brand branding (logo, colors, name) for the resolved brand
        if (resolvedBrandId) {
          fetch(`/api/brand?brandId=${encodeURIComponent(resolvedBrandId)}`)
            .then((r) => r.ok ? r.json() : null)
            .then((data) => {
              if (data && (data.logo || data.primaryColor || data.name)) {
                setBrand({
                  name: data.name || undefined,
                  logo: data.logo || undefined,
                  primaryColor: data.primaryColor || undefined,
                  secondaryColor: data.secondaryColor || undefined,
                  accentColor: data.accentColor || undefined,
                  signatureName: data.signatureName || undefined,
                  signatureTitle: data.signatureTitle || undefined,
                  website: data.website || undefined,
                  websiteUrl: data.websiteUrl || undefined,
                  url: data.url || undefined,
                });
              }
            })
            .catch(() => {}); // non-critical
        }

        const ets = (pubData.eventTypes || []).map((r: Record<string, unknown>) => ({
          ...r, id: r.id, name: r.name || r.title || "", active: r.active ?? r.isActive ?? false,
          bufferBefore: (r.bufferBefore as number) || 0, bufferAfter: (r.bufferAfter as number) || 0,
          location: r.location || "google_meet",
        } as EventType)).filter((e: EventType) => e.active);
        setEventTypes(ets);

        const rules = (pubData.availability || []).sort((a: AvailabilityRule, b: AvailabilityRule) => a.dayOfWeek - b.dayOfWeek) as AvailabilityRule[];
        setAvail(rules);

        const bks = (pubData.bookings || []).map((b: Record<string, unknown>) => ({
          ...b,
          startTime: wrapTimestamp(b.startTime as string),
          endTime: wrapTimestamp(b.endTime as string),
        })) as Booking[];
        setBookings(bks);

        // Fetch Google Calendar busy times so we block occupied slots
        const resolvedBrand = profile.brandId || null;
        let calBusy: BusyInterval[] = [];
        if (resolvedBrand) {
          try {
            const now = new Date();
            const timeMin = now.toISOString();
            const timeMax = addDays(now, 60).toISOString();
            const busyRes = await fetch(
              `/api/calendar/busy?hostUid=${encodeURIComponent(profile.uid)}&brandId=${encodeURIComponent(resolvedBrand)}&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`,
            );
            if (busyRes.ok) {
              const { busy } = (await busyRes.json()) as { busy: Array<{ start: string; end: string }> };
              calBusy = busy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
              setBusyTimes(calBusy);
            }
          } catch (e) {
            console.warn("Failed to fetch calendar busy times:", e);
          }
        }

        // Default duration
        const durations = ([...new Set(ets.map((e: EventType) => e.duration))] as number[]).sort((a, b) => a - b);
        const defDur = durations.length > 0 ? durations[Math.floor(durations.length / 2)] : null;

        // Check URL params
        const pDate = sp.get("date");
        const pTime = sp.get("time");
        const pLen = sp.get("len");
        if (pLen) { const n = parseInt(pLen); if (durations.includes(n)) { setSelDuration(n as number | null); } else { setSelDuration(defDur as number | null); } }
        else { setSelDuration(defDur as number | null); }

        const activeDur = pLen ? parseInt(pLen) : defDur;
        const activeEt = ets.find((e: EventType) => e.duration === activeDur) || null;

        // Find first available day
        const today = startOfDay(new Date());
        let firstDay: Date | null = null;

        if (pDate) {
          const pd = new Date(pDate + "T00:00:00");
          if (!isNaN(pd.getTime())) {
            firstDay = startOfDay(pd);
          }
        }

        if (!firstDay && activeEt) {
          for (let i = 0; i < 60; i++) {
            const c = addDays(today, i);
            if (openSlots(c, activeEt, rules, bks, calBusy).some(s => s.status === 'available')) { firstDay = c; break; }
          }
        }
        if (!firstDay) firstDay = today;

        setSelDate(firstDay);
        setWeekStart(addDays(firstDay, -firstDay.getDay()));

        // Restore slot from URL
        if (pDate && pTime && activeEt && firstDay) {
          const slots = openSlots(firstDay, activeEt, rules, bks, calBusy);
          const [tH, tM] = pTime.split(":").map(Number);
          const match = slots.find((s) => s.status === 'available' && s.start.getHours() === tH && s.start.getMinutes() === tM);
          if (match) { setSelSlot(match); setStep("details"); }
        }
      } catch (e) { console.error(e); setNotFound(true); }
      finally { setLoading(false); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  /* ---------------------------------------------------------------- */
  /*  Derived                                                          */
  /* ---------------------------------------------------------------- */

  const durations = useMemo(() => [...new Set(eventTypes.map((e) => e.duration))].sort((a, b) => a - b), [eventTypes]);
  const selEt = useMemo(() => eventTypes.find((e) => e.duration === selDuration) || null, [eventTypes, selDuration]);
  const shortEt = useMemo(() => eventTypes.length ? eventTypes.reduce((m, e) => e.duration < m.duration ? e : m, eventTypes[0]) : null, [eventTypes]);

  const isFreeNow = useMemo(() => {
    const now = new Date();
    const rule = avail.find((r) => r.dayOfWeek === now.getDay() && r.enabled);
    if (!rule) return false;
    const [sH, sM] = rule.startTime.split(":").map(Number);
    const [eH, eM] = rule.endTime.split(":").map(Number);
    const rs = setMinutes(setHours(startOfDay(now), sH), sM);
    const re = setMinutes(setHours(startOfDay(now), eH), eM);
    if (isBefore(now, rs) || isAfter(now, re)) return false;
    if (bookings.some((b) => b.status !== "cancelled" && isAfter(now, b.startTime.toDate()) && isBefore(now, b.endTime.toDate()))) return false;
    // Also check calendar busy times
    if (busyTimes.some((bt) => isAfter(now, bt.start) && isBefore(now, bt.end))) return false;
    return true;
  }, [avail, bookings, busyTimes]);

  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const hasOpen = useCallback((d: Date) => {
    if (isBefore(startOfDay(d), startOfDay(new Date()))) return false;
    if (!selEt) return false;
    return openSlots(d, selEt, avail, bookings, busyTimes).some(s => s.status === 'available');
  }, [selEt, avail, bookings, busyTimes]);

  const slots = useMemo(() => {
    if (!selDate || !selEt) return [];
    return openSlots(selDate, selEt, avail, bookings, busyTimes);
  }, [selDate, selEt, avail, bookings, busyTimes]);

  const morning = useMemo(() => slots.filter((s) => s.start.getHours() < 12), [slots]);
  const afternoon = useMemo(() => slots.filter((s) => s.start.getHours() >= 12 && s.start.getHours() < 17), [slots]);
  const evening = useMemo(() => slots.filter((s) => s.start.getHours() >= 17), [slots]);

  const nextAvail = useMemo((): { date: Date; label: string } | null => {
    if (!selEt) return null;
    if (slots.length > 0) return null;
    const today = startOfDay(new Date());
    for (let i = 0; i < 60; i++) {
      const c = addDays(today, i);
      if (selDate && isSameDay(c, selDate)) continue;
      const s = openSlots(c, selEt, avail, bookings, busyTimes);
      if (s.some(sl => sl.status === 'available')) return { date: c, label: format(c, "EEEE, MMM d") };
    }
    return null;
  }, [selEt, selDate, avail, bookings, busyTimes, slots]);

  const monthLabel = useMemo(() => {
    const f = dates[0]; const l = dates[6];
    if (!f || !l) return "";
    if (format(f, "MMMM yyyy") === format(l, "MMMM yyyy")) return format(f, "MMMM yyyy");
    return `${format(f, "MMM yyyy")} / ${format(l, "MMM yyyy")}`;
  }, [dates]);

  const firstName = (host?.displayName ?? "").split(" ")[0] || "";
  const etName = selEt ? cleanName(selEt.name as string) : "";
  const etLoc = selEt ? locLabel(selEt) : "Video";

  /* ---------------------------------------------------------------- */
  /*  Handlers                                                         */
  /* ---------------------------------------------------------------- */

  function pickSlot(s: Slot) {
    setSelSlot(s);
    setMode("scheduled");
    setSlotTaken(false);
    setFormErr(null);
    setErrField(null);
    setStep("details");
    // Push URL
    if (selDate) {
      const dp = format(selDate, "yyyy-MM-dd");
      const tp = format(s.start, "HH:mm");
      window.history.pushState({}, "", `/${username}?date=${dp}&time=${tp}&len=${selDuration}`);
    }
    // Focus name on desktop
    setTimeout(() => {
      if (window.matchMedia("(pointer: fine)").matches) nameRef.current?.focus();
      else headingRef.current?.focus();
    }, 250);
  }

  function pickNow() {
    setMode("now");
    setSelSlot(null);
    setSlotTaken(false);
    setFormErr(null);
    setErrField(null);
    setStep("details");
    window.history.pushState({}, "", `/${username}?now=1`);
    setTimeout(() => {
      if (window.matchMedia("(pointer: fine)").matches) nameRef.current?.focus();
      else headingRef.current?.focus();
    }, 250);
  }

  function goBack() {
    setStep("pick");
    setSlotTaken(false);
    setFormErr(null);
    setErrField(null);
    window.history.pushState({}, "", `/${username}`);
  }

  // Browser back
  useEffect(() => {
    function onPop() {
      if (step === "details") setStep("pick");
      else if (step === "booked") { setMeetLink(null); setStep("pick"); }
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [step]);

  function changeDuration(d: number) {
    setSelDuration(d);
    setSelSlot(null);
  }

  function changeDate(d: Date) {
    setSelDate(d);
    setSelSlot(null);
    setSlotTaken(false);
  }

  function jumpNext() {
    if (!nextAvail) return;
    setWeekStart(addDays(nextAvail.date, -nextAvail.date.getDay()));
    setSelDate(nextAvail.date);
    setSelSlot(null);
  }

  function prevWeek() {
    const thisWs = addDays(startOfDay(new Date()), -startOfDay(new Date()).getDay());
    const p = addDays(weekStart, -7);
    const ws = isBefore(p, thisWs) ? thisWs : p;
    setWeekStart(ws);
    const nd = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const fa = nd.find((d) => hasOpen(d));
    if (fa) { setSelDate(fa); setSelSlot(null); }
  }

  function nextWeek() {
    const ws = addDays(weekStart, 7);
    setWeekStart(ws);
    const nd = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const fa = nd.find((d) => hasOpen(d));
    if (fa) { setSelDate(fa); setSelSlot(null); }
  }

  async function submit() {
    if (!host) return;
    const et = mode === "now" ? shortEt : selEt;
    if (!et) return;

    if (!gName.trim()) { setFormErr(`Add your name so ${firstName} knows who is joining.`); setErrField("name"); return; }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(gEmail.trim())) { setFormErr("Enter a valid email so we can send the invite."); setErrField("email"); return; }

    setSubmitting(true);
    setFormErr(null);
    setErrField(null);

    try {
      let start: Date, end: Date;
      if (mode === "now") {
        start = talkNowStart();
        end = addMinutes(start, et.duration);
      } else {
        if (!selSlot) return;
        // Re-check slot freshness
        const freshRes = await fetch(`/api/meetings/public?slug=${encodeURIComponent(username)}`);
        const freshData = freshRes.ok ? await freshRes.json() : { bookings: [] };
        const fresh = (freshData.bookings || []).map((b: Record<string, unknown>) => ({
          ...b,
          startTime: wrapTimestamp(b.startTime as string),
          endTime: wrapTimestamp(b.endTime as string),
        })) as Booking[];
        const conflict = fresh.some((b) => {
          if (b.status === "cancelled") return false;
          return isBefore(selSlot.start, b.endTime.toDate()) && isAfter(selSlot.end, b.startTime.toDate());
        });
        if (conflict) {
          setBookings(fresh);
          setSlotTaken(true);
          setStep("pick");
          setSubmitting(false);
          return;
        }
        start = selSlot.start;
        end = selSlot.end;
      }

      const id = nanoid(16);
      const bookingRes = await fetch("/api/meetings/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id, hostUid: host.uid, brandId: brandId || host.brandId || null,
          eventTypeId: et.id, guestName: gName.trim(), guestEmail: gEmail.trim(),
          guestTimezone: tz, startTime: start.toISOString(), endTime: end.toISOString(),
          status: "confirmed", cancelToken: nanoid(32), ...(gNote.trim() ? { notes: gNote.trim() } : {}),
        }),
      });
      if (!bookingRes.ok) throw new Error("Booking failed");

      setStep("booked");
      window.history.pushState({}, "", `/${username}?booked=1`);

      // Fire-and-forget: create Google Calendar event + Meet link
      fetch("/api/bookings/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: id }),
      })
        .then((r) => r.json())
        .then((res: { meetLink?: string }) => {
          if (res.meetLink) setMeetLink(res.meetLink);
        })
        .catch((err) => console.warn("Calendar sync:", err));
    } catch (e) {
      console.error(e);
      setFormErr("We couldn't book that. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
      {/* Skeleton */}
      <div className="w-full max-w-[560px] mx-4">
        <div className="bg-white rounded-[28px] p-7 space-y-5" style={{ border: `1.5px solid ${BORDER}` }}>
          <div className="flex items-center gap-4">
            <div className="w-[60px] h-[60px] rounded-full animate-pulse" style={{ background: BORDER_LIGHT }} />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-40 rounded animate-pulse" style={{ background: BORDER_LIGHT }} />
              <div className="h-4 w-28 rounded animate-pulse" style={{ background: BORDER_LIGHT }} />
            </div>
          </div>
          <div className="h-px" style={{ background: BORDER_LIGHT }} />
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: BORDER_LIGHT }} />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl animate-pulse" style={{ background: BORDER_LIGHT }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (notFound || !host) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: PAGE_BG }}>
      <div className="bg-white rounded-[28px] p-8 text-center max-w-sm mx-4" style={{ border: `1.5px solid ${BORDER}` }}>
        <h1 className="text-2xl font-extrabold mb-2" style={{ color: INK, fontFamily: "Inter, sans-serif" }}>This booking link doesn&apos;t exist</h1>
        <a href="https://slotitnow.com" className="text-sm underline" style={{ color: AMBER }}>Go to SlotIt</a>
      </div>
    </div>
  );

  /* ---- Brand-derived accent color ---- */
  const brandAccent = brand?.primaryColor || AMBER;
  const brandAccentBg = brand?.primaryColor ? `${brand.primaryColor}18` : AVATAR_BG;

  /* ---- shared: host header ---- */
  const header = (
    <div className="px-7 pt-7 pb-5" style={{ borderBottom: `1.5px solid ${BORDER_LIGHT}` }}>
      <div className="flex items-center gap-4">
        {/* Brand logo takes priority over user avatar */}
        {brand?.logo ? (
          <Image src={brand.logo} alt={brand.name || host.displayName || host.username} width={60} height={60}
            className="w-[60px] h-[60px] rounded-full object-contain shrink-0" style={{ border: `1.5px solid ${BORDER}`, background: "#fff" }} />
        ) : host.avatarUrl ? (
          <Image src={host.avatarUrl} alt={host.displayName || host.username} width={60} height={60}
            className="w-[60px] h-[60px] rounded-full object-cover shrink-0" style={{ border: `1.5px solid ${BORDER}` }} />
        ) : (
          <div className="w-[60px] h-[60px] rounded-full flex items-center justify-center text-xl shrink-0"
            style={{ background: AVATAR_BG, color: "#5C4A1E", fontWeight: 800, fontFamily: "Inter, sans-serif" }}>
            {initials(host.displayName || host.username || "")}
          </div>
        )}
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: INK, fontFamily: "Inter, sans-serif", letterSpacing: "-0.02em" }}>
            {brand?.signatureName || host.displayName || host.username}
          </h1>
          {brand?.signatureTitle && (
            <p style={{ fontSize: 14, fontWeight: 600, color: brandAccent, fontFamily: "Inter, sans-serif" }}>
              {brand.signatureTitle}{brand?.name ? `, ${brand.name}` : ""}
            </p>
          )}
          {!brand?.signatureTitle && brand?.name && (
            <p style={{ fontSize: 14, fontWeight: 600, color: brandAccent, fontFamily: "Inter, sans-serif" }}>
              {brand.name}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  /* ---- STEP 3: Booked ---- */
  if (step === "booked") {
    const et = mode === "now" ? shortEt : selEt;
    const isNowMode = mode === "now";
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
        <div className="w-full max-w-[560px]">
          <div className="bg-white rounded-[28px] overflow-hidden" style={{ border: `1.5px solid ${BORDER}` }}>
            {header}
            <div className="px-7 py-8 text-center space-y-5">
              {/* Circle */}
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto"
                style={{ background: isNowMode ? GREEN_BG : AVATAR_BG }}>
                <Check className="w-8 h-8" style={{ color: isNowMode ? GREEN_DARK : INK }} strokeWidth={3} />
              </div>
              <h2 ref={headingRef} tabIndex={-1} className="outline-none"
                style={{ fontSize: 28, fontWeight: 800, color: INK, fontFamily: "Inter, sans-serif" }}>
                {isNowMode ? `${firstName} is on the way` : "You’re booked"}
              </h2>
              {/* Summary */}
              {et && (
                <p style={{ fontSize: 18, fontWeight: 700, color: INK, fontFamily: "Inter, sans-serif" }}>
                  {isNowMode
                    ? `Now · ${et.duration} min with ${firstName}`
                    : selSlot && selDate
                      ? `${format(selDate, "EEE, MMM d")} · ${selSlot.label} · ${et.duration} min`
                      : ""}
                </p>
              )}
              <p style={{ fontSize: 15, color: HINT, fontFamily: "Inter, sans-serif", lineHeight: 1.6 }}>
                {isNowMode
                  ? meetLink
                    ? `${firstName} is ready. Join the call below.`
                    : `${firstName} will join in about 5 minutes. Setting up the call…`
                  : `An invite with the video link is on its way to ${gEmail}. We'll send a reminder before it starts.`}
              </p>
              {/* Meet link button */}
              {meetLink ? (
                <a
                  href={meetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition-transform active:scale-[0.97]"
                  style={{
                    background: isNowMode ? GREEN : brandAccent,
                    color: "#fff",
                    fontSize: 17,
                    fontWeight: 800,
                    fontFamily: "Inter, sans-serif",
                    padding: "14px 32px",
                    textDecoration: "none",
                  }}
                >
                  <Video className="w-5 h-5" />
                  Join the call
                </a>
              ) : isNowMode ? (
                <div className="flex items-center justify-center gap-2" style={{ color: HINT, fontSize: 14, fontFamily: "Inter, sans-serif" }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Meet link…
                </div>
              ) : null}
            </div>
          </div>
          <Footer brand={brand} />
        </div>
      </div>
    );
  }

  /* ---- STEP 2: Details ---- */
  if (step === "details") {
    const et = mode === "now" ? shortEt : selEt;
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
        <div className="w-full max-w-[560px]">
          <div className="bg-white rounded-[28px] overflow-hidden" style={{ border: `1.5px solid ${BORDER}` }}>
            {header}
            <div className="px-7 py-6 space-y-5" style={{ animation: "fadeSlideUp 200ms ease-out" }}>
              {/* Summary bar */}
              <div className="flex items-center gap-3 rounded-2xl p-4" style={{ background: PAGE_BG, border: `1.5px solid ${BORDER}` }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: brandAccent }}>
                  <Calendar className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p ref={headingRef} tabIndex={-1} className="outline-none"
                    style={{ fontSize: 16, fontWeight: 800, color: INK, fontFamily: "Inter, sans-serif" }}>
                    {mode === "now"
                      ? `Now · ${shortEt?.duration || 15} min with ${firstName}`
                      : selSlot && selDate
                        ? `${format(selDate, "EEE, MMM d")} · ${selSlot.label} · ${selDuration} min`
                        : ""}
                  </p>
                  <p style={{ fontSize: 13, color: HINT, fontFamily: "Inter, sans-serif" }}>
                    {et ? `${cleanName(et.name as string)} · ${locLabel(et)}` : ""} · {tzCity(tz)} time
                  </p>
                </div>
                <button onClick={goBack} className="underline underline-offset-2 text-sm shrink-0"
                  style={{ color: brandAccent, fontWeight: 600, fontFamily: "Inter, sans-serif" }}>
                  Change
                </button>
              </div>

              {/* Name */}
              <div>
                <label htmlFor="guest-name" className="block mb-1.5"
                  style={{ fontSize: 14, fontWeight: 600, color: INK, fontFamily: "Inter, sans-serif" }}>
                  Your name
                </label>
                <input ref={nameRef} id="guest-name" type="text" autoComplete="name" placeholder="Jane Smith"
                  value={gName} onChange={(e) => { setGName(e.target.value); setFormErr(null); setErrField(null); }}
                  aria-invalid={errField === "name"}
                  className="w-full rounded-xl px-4 bg-white outline-none transition"
                  style={{ border: `1.5px solid ${errField === "name" ? RED : BORDER}`, minHeight: 48, fontSize: 16,
                    color: INK, fontFamily: "Inter, sans-serif" }}
                  onFocus={(e) => e.currentTarget.style.boxShadow = `0 0 0 2px ${brandAccent}, 0 0 0 3px white`}
                  onBlur={(e) => e.currentTarget.style.boxShadow = "none"} />
              </div>

              {/* Email */}
              <div>
                <label htmlFor="guest-email" className="block mb-1.5"
                  style={{ fontSize: 14, fontWeight: 600, color: INK, fontFamily: "Inter, sans-serif" }}>
                  Email
                </label>
                <input id="guest-email" type="email" autoComplete="email" placeholder="jane@company.com"
                  value={gEmail} onChange={(e) => { setGEmail(e.target.value); setFormErr(null); setErrField(null); }}
                  aria-invalid={errField === "email"}
                  className="w-full rounded-xl px-4 bg-white outline-none transition"
                  style={{ border: `1.5px solid ${errField === "email" ? RED : BORDER}`, minHeight: 48, fontSize: 16,
                    color: INK, fontFamily: "Inter, sans-serif" }}
                  onFocus={(e) => e.currentTarget.style.boxShadow = `0 0 0 2px ${brandAccent}, 0 0 0 3px white`}
                  onBlur={(e) => e.currentTarget.style.boxShadow = "none"} />
              </div>

              {/* Note toggle */}
              {!showNote ? (
                <button onClick={() => setShowNote(true)} className="text-sm underline underline-offset-2"
                  style={{ color: brandAccent, fontWeight: 600, fontFamily: "Inter, sans-serif" }}>
                  + Add a note for {firstName}
                </button>
              ) : (
                <div>
                  <label htmlFor="guest-note" className="block mb-1.5"
                    style={{ fontSize: 14, fontWeight: 600, color: INK, fontFamily: "Inter, sans-serif" }}>
                    Note for {firstName} <span style={{ fontWeight: 400, color: HINT }}>(optional)</span>
                  </label>
                  <textarea id="guest-note" rows={2} value={gNote} onChange={(e) => setGNote(e.target.value)}
                    className="w-full rounded-xl px-4 py-3 bg-white outline-none transition resize-none"
                    style={{ border: `1.5px solid ${BORDER}`, fontSize: 16, color: INK, fontFamily: "Inter, sans-serif" }}
                    onFocus={(e) => e.currentTarget.style.boxShadow = `0 0 0 2px ${brandAccent}, 0 0 0 3px white`}
                    onBlur={(e) => e.currentTarget.style.boxShadow = "none"} />
                </div>
              )}

              {/* Error */}
              {formErr && (
                <p role="alert" style={{ fontSize: 14, color: RED, fontFamily: "Inter, sans-serif", textAlign: "center" }}>
                  {formErr}
                </p>
              )}

              {/* Submit */}
              <button onClick={() => void submit()}
                className="w-full flex items-center justify-center gap-2 text-white rounded-full transition"
                style={{ minHeight: 52, background: INK, fontSize: 16, fontWeight: 700, fontFamily: "Inter, sans-serif" }}
                onMouseEnter={(e) => e.currentTarget.style.background = brandAccent}
                onMouseLeave={(e) => e.currentTarget.style.background = INK}>
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "Booking…" : mode === "now" ? "Start the call" : "Slot it in"}
              </button>

              <p className="text-center" style={{ fontSize: 13, color: HINT, fontFamily: "Inter, sans-serif" }}>
                No account needed. You&apos;ll get an invite and a reminder.
              </p>
            </div>
          </div>
          <Footer brand={brand} />
        </div>
      </div>
    );
  }

  /* ---- STEP 1: Pick ---- */
  const prevDisabled = isBefore(weekStart, addDays(startOfDay(new Date()), 1));

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: PAGE_BG }}>
      <style>{`@keyframes fadeSlideUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 0s !important; } }`}</style>
      <div className="w-full max-w-[560px]">
        <div className="bg-white rounded-[28px] overflow-hidden" style={{ border: `1.5px solid ${BORDER}` }}>
          {header}
          <div className="px-7 py-6 space-y-5">

            {/* Now mode */}
            {isFreeNow && shortEt && (
              <div className="rounded-2xl px-5 py-4 flex items-center justify-between gap-4"
                style={{ background: GREEN_BG, border: `1.5px solid #BBF7D0` }}>
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-3 h-3 rounded-full mt-1.5 shrink-0" style={{ background: GREEN }} />
                  <div>
                    <p style={{ fontWeight: 700, color: GREEN_DARK, fontSize: 15, fontFamily: "Inter, sans-serif" }}>
                      {firstName} is free right now
                    </p>
                    <p style={{ fontSize: 13, color: GREEN_DARK, fontFamily: "Inter, sans-serif", opacity: 0.8, marginTop: 2 }}>
                      Start a {shortEt.duration} min video call in about 5 minutes
                    </p>
                  </div>
                </div>
                <button onClick={pickNow}
                  className="text-white px-5 py-2.5 rounded-full text-sm shrink-0 transition"
                  style={{ background: GREEN_DARK, fontWeight: 700, fontFamily: "Inter, sans-serif" }}
                  onMouseEnter={(e) => e.currentTarget.style.opacity = "0.9"}
                  onMouseLeave={(e) => e.currentTarget.style.opacity = "1"}>
                  Talk now
                </button>
              </div>
            )}

            {/* Slot taken notice */}
            {slotTaken && (
              <div className="rounded-xl px-4 py-3 text-center" style={{ background: "#FFF5F5", border: `1.5px solid #FECACA` }}>
                <p style={{ fontSize: 14, color: RED, fontFamily: "Inter, sans-serif" }}>
                  That time was just taken. Here are the next open times.
                </p>
              </div>
            )}

            {/* Meeting type + location */}
            {selEt && (
              <p style={{ fontSize: 16, fontFamily: "Inter, sans-serif" }}>
                <span style={{ fontWeight: 700, color: INK }}>{etName}</span>
                <span style={{ color: HINT }}> · {etLoc}</span>
              </p>
            )}

            {/* Duration chips */}
            {durations.length > 1 && (
              <div role="radiogroup" aria-label="Meeting length" className="inline-flex rounded-full p-1 gap-0.5"
                style={{ border: `1.5px solid ${BORDER}` }}>
                {durations.map((d) => (
                  <button key={d} role="radio" aria-checked={selDuration === d}
                    onClick={() => changeDuration(d)}
                    className="px-5 py-2 rounded-full text-sm transition-colors"
                    style={selDuration === d
                      ? { background: INK, color: "#fff", fontWeight: 700, fontFamily: "Inter, sans-serif" }
                      : { color: SECONDARY, fontWeight: 600, fontFamily: "Inter, sans-serif" }}>
                    {d} min
                  </button>
                ))}
              </div>
            )}

            {/* Week nav */}
            <div className="flex items-center justify-between">
              <button onClick={prevWeek} disabled={prevDisabled} aria-label="Previous week"
                className="p-1.5 rounded-lg transition" style={{ border: `1.5px solid ${BORDER}`, color: SECONDARY, opacity: prevDisabled ? 0.35 : 1 }}>
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span style={{ fontSize: 14, fontWeight: 600, color: SECONDARY, fontFamily: "Inter, sans-serif" }}>{monthLabel}</span>
              <button onClick={nextWeek} aria-label="Next week"
                className="p-1.5 rounded-lg transition" style={{ border: `1.5px solid ${BORDER}`, color: SECONDARY }}>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Day row */}
            <div className="grid grid-cols-7 gap-1.5">
              {dates.map((d) => {
                const today = isToday(d);
                const open = hasOpen(d);
                const sel = selDate ? isSameDay(d, selDate) : false;
                const past = isBefore(startOfDay(d), startOfDay(new Date()));

                return (
                  <button key={d.toISOString()}
                    onClick={() => open && changeDate(d)} disabled={!open}
                    aria-pressed={sel}
                    aria-label={`${format(d, "EEEE, MMMM d")}${!open ? ", no times" : ""}`}
                    className="flex flex-col items-center py-2.5 rounded-xl transition relative"
                    style={{
                      minHeight: 44,
                      fontFamily: "Inter, sans-serif",
                      ...(sel
                        ? { background: INK, color: "#fff", border: `1.5px solid ${INK}` }
                        : open
                          ? { border: `1.5px solid ${BORDER}`, color: SECONDARY, cursor: "pointer" }
                          : { border: `1.5px solid ${BORDER_LIGHT}`, color: DISABLED_TEXT, cursor: "default", opacity: past ? 0.4 : 1 }),
                    }}>
                    <span className="text-[11px] leading-tight mb-0.5" style={{ color: sel ? "rgba(255,255,255,0.75)" : open ? HINT : DISABLED_TEXT }}>
                      {today ? "Today" : format(d, "EEE")}
                    </span>
                    <span style={{ fontWeight: 800, fontSize: 16, fontVariantNumeric: "tabular-nums" }}>{format(d, "d")}</span>
                    {/* Dot */}
                    {open && !sel && <div className="absolute bottom-1.5 w-[5px] h-[5px] rounded-full" style={{ background: brandAccent }} />}
                    {sel && <div className="absolute bottom-1.5 w-[5px] h-[5px] rounded-full" style={{ background: AVATAR_BG }} />}
                  </button>
                );
              })}
            </div>

            {/* Slot groups */}
            {slots.length > 0 ? (
              <>
                {renderGroup(morning, "MORNING")}
                {renderGroup(afternoon, "AFTERNOON")}
                {renderGroup(evening, "EVENING")}
              </>
            ) : selEt && selDate ? (
              <div className="text-center py-4 space-y-3">
                <p style={{ fontSize: 14, color: HINT, fontFamily: "Inter, sans-serif" }}>No times this week</p>
                {nextAvail && (
                  <button onClick={jumpNext}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm transition"
                    style={{ background: INK, color: "#fff", fontWeight: 700, fontFamily: "Inter, sans-serif" }}>
                    Next available: {nextAvail.label}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
                {!nextAvail && (
                  <p style={{ fontSize: 14, color: HINT, fontFamily: "Inter, sans-serif" }}>
                    {firstName} has no open times right now.
                  </p>
                )}
              </div>
            ) : null}

            {/* Timezone */}
            {slots.length > 0 && (
              <div className="flex items-center gap-1.5" style={{ fontSize: 14, color: HINT, fontFamily: "Inter, sans-serif" }}>
                <Globe className="w-3.5 h-3.5" />
                <span>Times in {tzCity(tz)} ({tzAbbr(tz)})</span>
                <span style={{ color: HINT }}>·</span>
                <button onClick={() => setShowTz(!showTz)} className="underline underline-offset-2"
                  style={{ color: brandAccent, fontWeight: 600 }}>
                  Change
                </button>
              </div>
            )}

            {showTz && (
              <div className="space-y-2">
                <input type="text" placeholder="Search time zones…" value={tzSearch}
                  onChange={(e) => setTzSearch(e.target.value)} autoFocus
                  className="w-full rounded-xl px-4 bg-white outline-none"
                  style={{ border: `1.5px solid ${BORDER}`, minHeight: 44, fontSize: 14, color: INK, fontFamily: "Inter, sans-serif" }}
                  onFocus={(e) => e.currentTarget.style.boxShadow = `0 0 0 2px ${brandAccent}, 0 0 0 3px white`}
                  onBlur={(e) => e.currentTarget.style.boxShadow = "none"} />
                <div className="max-h-48 overflow-y-auto rounded-xl" style={{ border: `1.5px solid ${BORDER}` }}>
                  {COMMON_TZ.filter((t) => !tzSearch || t.toLowerCase().includes(tzSearch.toLowerCase())).map((t) => (
                    <button key={t} onClick={() => { setTz(t); setShowTz(false); setTzSearch(""); }}
                      className="w-full text-left px-4 py-2.5 transition-colors"
                      style={{ fontSize: 14, color: t === tz ? brandAccent : INK, fontWeight: t === tz ? 700 : 400,
                        fontFamily: "Inter, sans-serif", background: t === tz ? PAGE_BG : "white" }}>
                      {tzCity(t)} ({tzAbbr(t)})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <Footer brand={brand} />
      </div>
    </div>
  );

  /* ---- slot group ---- */
  function renderGroup(items: Slot[], label: string) {
    if (items.length === 0) return null;
    return (
      <div>
        <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: HINT,
          fontFamily: "Inter, sans-serif", marginBottom: 8 }}>
          {label}
        </p>
        <div className="grid grid-cols-4 gap-2 max-[380px]:grid-cols-3">
          {items.map((s) => {
            const isBusy = s.status === 'busy';
            const hov = !isBusy && hovSlot === s.start.getTime();
            return (
              <button key={s.start.toISOString()}
                onClick={() => !isBusy && pickSlot(s)}
                onMouseEnter={() => !isBusy && setHovSlot(s.start.getTime())}
                onMouseLeave={() => setHovSlot(null)}
                disabled={isBusy}
                className="rounded-xl transition-all"
                style={{
                  minHeight: 48, fontWeight: 600, fontSize: 15, fontFamily: "Inter, sans-serif",
                  fontVariantNumeric: "tabular-nums",
                  border: hov ? `1.5px solid ${brandAccent}` : `1.5px solid ${BORDER}`,
                  color: isBusy ? DISABLED_TEXT : SECONDARY,
                  background: isBusy ? '#FAFAF8' : 'white',
                  cursor: isBusy ? 'default' : 'pointer',
                  textDecoration: isBusy ? 'line-through' : 'none',
                  opacity: isBusy ? 0.6 : 1,
                }}>
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
}

/* ------------------------------------------------------------------ */
/*  Footer                                                             */
/* ------------------------------------------------------------------ */

function Footer({ brand }: { brand?: { name?: string; logo?: string; website?: string; websiteUrl?: string; url?: string } | null }) {
  return (
    <div className="text-center mt-6 mb-4">
      <div className="inline-flex items-center gap-2 flex-wrap justify-center"
        style={{ fontSize: 14, color: HINT, fontFamily: "Inter, sans-serif" }}>
        <a href="https://slotitnow.com" className="inline-flex items-center gap-2 transition-colors" style={{ color: HINT }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 64 64" aria-label="SlotIt" className="shrink-0">
            <rect x="8" y="12" width="48" height="44" rx="9" fill="none" stroke={INK} strokeWidth="3.5" />
            <path d="M8 24 H56 M22 6 V16 M42 6 V16" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <rect x="16" y="29" width="32" height="6" rx="3" fill="none" stroke={INK} strokeWidth="2" opacity="0.4" />
            <rect x="16" y="38" width="32" height="7" rx="3.5" fill={AMBER} />
            <rect x="16" y="48" width="32" height="2" rx="1" fill={INK} opacity="0.4" />
          </svg>
          <span>Scheduled with{" "}
            <span style={{ fontWeight: 700, color: INK }}>Slot</span>
            <span style={{ fontWeight: 700, color: AMBER }}>It</span>
          </span>
        </a>
        {brand?.name && (
          <>
            <span style={{ color: DISABLED_TEXT }}>·</span>
            <a
              href={brand.website ?? brand.websiteUrl ?? brand.url ?? "https://rabbito.social"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:opacity-80 transition"
            >
              <span>Powered by</span>
              {brand.logo && (
                <img src={brand.logo} alt={brand.name} width={18} height={18}
                  className="rounded-full object-contain" style={{ border: `1px solid ${BORDER}` }} />
              )}
              <span style={{ fontWeight: 700, color: INK }}>{brand.name}</span>
            </a>
          </>
        )}
      </div>
    </div>
  );
}
