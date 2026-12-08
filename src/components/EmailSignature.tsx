"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { fetchBrandData, fetchUserBlogs } from "@/lib/api/brand";
import {
  uploadGmailSignature,
  saveSignatureSettings,
  getSignatureSettings,
} from "@/lib/api/gmail";
import type { AvailabilityRule, EventType } from "@/lib/types";
import {
  Copy,
  Code,
  Check,
  Loader2,
  Mail,
  RefreshCw,
  Pencil,
  X,
  Save,
  Upload,
  Clock,
  MousePointerClick,
  AlignLeft,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SignatureStyle = "simple" | "with-times" | "button";

interface SignatureProfile {
  logo: string;
  brandName: string;
  website: string;
  slogan: string;
  primaryColor: string;
  fullName: string;
  title: string;
  bookingLink: string;
  bookingText: string;
  lastSynced: number;
}

interface SignatureToggles {
  showLogo: boolean;
  showBookingLink: boolean;
  showSlotIt: boolean;
}

interface TimeSlot {
  date: string; // "Mon, Dec 9"
  time: string; // "10:00 AM"
  isoDate: string; // "2024-12-09"
  isoTime: string; // "10:00"
}

interface BrandMeta {
  slug: string;
  displayName: string;
  logo: string;
  role: string;
}

interface CachedBrands {
  brands: BrandMeta[];
  lastSynced: number;
}

// ---------------------------------------------------------------------------
// LocalStorage helpers
// ---------------------------------------------------------------------------

function loadSignature(uid: string, brandSlug: string): SignatureProfile | null {
  try {
    const raw = localStorage.getItem(`sig:${uid}:${brandSlug}`);
    return raw ? (JSON.parse(raw) as SignatureProfile) : null;
  } catch { return null; }
}

function saveSignatureLocal(uid: string, brandSlug: string, profile: SignatureProfile): void {
  localStorage.setItem(`sig:${uid}:${brandSlug}`, JSON.stringify(profile));
}

function loadCachedBrands(uid: string): CachedBrands | null {
  try {
    const raw = localStorage.getItem(`sig:${uid}:__brands__`);
    return raw ? (JSON.parse(raw) as CachedBrands) : null;
  } catch { return null; }
}

function saveCachedBrands(uid: string, data: CachedBrands): void {
  localStorage.setItem(`sig:${uid}:__brands__`, JSON.stringify(data));
}

// ---------------------------------------------------------------------------
// Auth header helper
// ---------------------------------------------------------------------------

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("slotit-token") : null;
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

// ---------------------------------------------------------------------------
// Compute next available time slots from availability rules
// ---------------------------------------------------------------------------

function computeNextSlots(
  avail: AvailabilityRule[],
  eventTypes: EventType[],
  count: number = 3,
): TimeSlot[] {
  const et = eventTypes.find((e) => e.active) || eventTypes[0];
  if (!et || avail.length === 0) return [];

  const duration = et.duration || 30;
  const slots: TimeSlot[] = [];
  const now = new Date();
  const cursor = new Date(now);

  // Look up to 14 days ahead
  for (let d = 0; d < 14 && slots.length < count; d++) {
    const day = new Date(cursor);
    day.setDate(now.getDate() + d);
    const dayOfWeek = day.getDay();

    const rule = avail.find((r) => r.dayOfWeek === dayOfWeek && r.enabled);
    if (!rule) continue;

    const [sH, sM] = rule.startTime.split(":").map(Number);
    const [eH, eM] = rule.endTime.split(":").map(Number);

    const dayStart = new Date(day);
    dayStart.setHours(sH, sM, 0, 0);
    const dayEnd = new Date(day);
    dayEnd.setHours(eH, eM, 0, 0);

    // Start at the beginning of the window (or now if today)
    let slotStart = new Date(dayStart);
    if (d === 0 && slotStart < now) {
      slotStart = new Date(now);
      // Round up to next 15-min
      const mins = slotStart.getMinutes();
      if (mins % 15 !== 0) {
        slotStart.setMinutes(Math.ceil(mins / 15) * 15, 0, 0);
      }
    }

    while (slots.length < count) {
      const slotEnd = new Date(slotStart.getTime() + duration * 60000);
      if (slotEnd > dayEnd) break;

      const dateStr = slotStart.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      const timeStr = slotStart.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
      const isoDate = `${slotStart.getFullYear()}-${String(slotStart.getMonth() + 1).padStart(2, "0")}-${String(slotStart.getDate()).padStart(2, "0")}`;
      const isoTime = `${String(slotStart.getHours()).padStart(2, "0")}:${String(slotStart.getMinutes()).padStart(2, "0")}`;

      slots.push({ date: dateStr, time: timeStr, isoDate, isoTime });

      // Jump to next slot
      slotStart = new Date(slotStart.getTime() + (duration <= 15 ? 15 : 30) * 60000);
    }
  }

  return slots;
}

// ---------------------------------------------------------------------------
// Sync brand API → signature profile
// ---------------------------------------------------------------------------

async function syncFromBrandApi(
  brandSlug: string,
  existing: SignatureProfile | null,
  displayName: string,
  bookingSlug: string | null,
  blogDisplayName: string,
  blogRole: string,
  blogLogo: string,
): Promise<SignatureProfile> {
  let brand: Record<string, unknown> = {};
  try {
    brand = await fetchBrandData(brandSlug);
  } catch (err) {
    console.error("Brand API fetch failed:", err);
  }

  const website =
    (brand.websiteUrl as string) ||
    (brand.website as string) ||
    (brand.url as string) ||
    "";

  return {
    logo: (brand.logo as string) || blogLogo || existing?.logo || "",
    brandName: blogDisplayName || existing?.brandName || brandSlug,
    website,
    slogan: (brand.slogan as string) || existing?.slogan || "",
    primaryColor:
      (brand.primaryColor as string) || existing?.primaryColor || "#E39C43",
    fullName:
      existing?.fullName ||
      (brand.signatureName as string) ||
      displayName,
    title:
      existing?.title ||
      (brand.signatureTitle as string) ||
      blogRole ||
      "",
    bookingLink:
      (bookingSlug ? `slotitnow.com/${bookingSlug}` : "") ||
      (brand.bookingLink as string) ||
      existing?.bookingLink ||
      "",
    bookingText:
      existing?.bookingText ||
      (brand.bookingText as string) ||
      "Schedule with SlotIt",
    lastSynced: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// HTML Signature Generators (table-based, email-safe)
// ---------------------------------------------------------------------------

const SLOTIT_MARK = "https://slotitnow.com/mark-light.svg";

function generateSimpleHtml(f: SignatureProfile, t: SignatureToggles): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  if (t.showLogo && f.logo) {
    rows.push(`
      <tr>
        <td style="padding-bottom:4px;">
          <img src="${f.logo}" alt="${f.brandName}" width="60" style="display:block;border:0;max-width:60px;height:auto;" />
        </td>
      </tr>`);
  }

  if (f.fullName) {
    rows.push(`
      <tr>
        <td style="font-size:15px;font-weight:bold;color:#1a1a1a;line-height:1.3;font-family:Arial,Helvetica,sans-serif;">
          ${f.fullName}
        </td>
      </tr>`);
  }

  const titleLine = [f.title, f.brandName].filter(Boolean).join(" · ");
  if (titleLine) {
    rows.push(`
      <tr>
        <td style="font-size:14px;color:#1a1a1a;line-height:1.3;padding-bottom:3px;font-family:Arial,Helvetica,sans-serif;">
          ${titleLine}
        </td>
      </tr>`);
  }

  if (f.website) {
    const href = f.website.startsWith("http") ? f.website : `https://${f.website}`;
    const display = f.website.replace(/^https?:\/\//, "");
    rows.push(`
      <tr>
        <td style="font-size:13px;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">${display}</a>
        </td>
      </tr>`);
  }

  if (f.slogan) {
    rows.push(`
      <tr>
        <td style="font-size:12px;color:${color};font-style:italic;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          ${f.slogan}
        </td>
      </tr>`);
  }

  if (t.showBookingLink && f.bookingLink) {
    const href = f.bookingLink.startsWith("http") ? f.bookingLink : `https://${f.bookingLink}`;
    const text = f.bookingText || "Schedule with SlotIt";
    const styledText = t.showSlotIt
      ? text.replace(
          /SlotIt/g,
          '<span style="font-weight:700;color:#1a1a1a;">Slot</span><span style="font-weight:700;color:#c8a251;">It</span>',
        )
      : text.replace(/\s*(?:with |on )?SlotIt/gi, "");
    const slotItIcon = t.showSlotIt
      ? `<img src="${SLOTIT_MARK}" alt="SlotIt" width="14" height="14" style="display:inline;vertical-align:middle;border:0;margin-right:4px;" />`
      : "";
    rows.push(`
      <tr>
        <td style="padding-top:4px;border-top:1px solid #e5e5e5;line-height:1.3;font-size:13px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">${slotItIcon}<span style="vertical-align:middle;">${styledText}</span></a>
        </td>
      </tr>`);
  }

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">${rows.join("")}\n</table>`;
}

function generateWithTimesHtml(
  f: SignatureProfile,
  t: SignatureToggles,
  slots: TimeSlot[],
): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  if (t.showLogo && f.logo) {
    rows.push(`
      <tr>
        <td style="padding-bottom:4px;">
          <img src="${f.logo}" alt="${f.brandName}" width="60" style="display:block;border:0;max-width:60px;height:auto;" />
        </td>
      </tr>`);
  }

  if (f.fullName) {
    rows.push(`
      <tr>
        <td style="font-size:15px;font-weight:bold;color:#1a1a1a;line-height:1.3;font-family:Arial,Helvetica,sans-serif;">
          ${f.fullName}
        </td>
      </tr>`);
  }

  const titleLine = [f.title, f.brandName].filter(Boolean).join(" · ");
  if (titleLine) {
    rows.push(`
      <tr>
        <td style="font-size:14px;color:#1a1a1a;line-height:1.3;padding-bottom:3px;font-family:Arial,Helvetica,sans-serif;">
          ${titleLine}
        </td>
      </tr>`);
  }

  if (f.website) {
    const href = f.website.startsWith("http") ? f.website : `https://${f.website}`;
    const display = f.website.replace(/^https?:\/\//, "");
    rows.push(`
      <tr>
        <td style="font-size:13px;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">${display}</a>
        </td>
      </tr>`);
  }

  if (f.slogan) {
    rows.push(`
      <tr>
        <td style="font-size:12px;color:${color};font-style:italic;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          ${f.slogan}
        </td>
      </tr>`);
  }

  // Time slots section
  if (t.showBookingLink && slots.length > 0 && f.bookingLink) {
    const baseHref = f.bookingLink.startsWith("http") ? f.bookingLink : `https://${f.bookingLink}`;

    // "My open times" header
    rows.push(`
      <tr>
        <td style="padding-top:6px;border-top:1px solid #e5e5e5;padding-bottom:4px;font-size:12px;color:#666;font-family:Arial,Helvetica,sans-serif;">
          ${t.showSlotIt ? `<img src="${SLOTIT_MARK}" alt="" width="12" height="12" style="display:inline;vertical-align:middle;border:0;margin-right:3px;" />` : ""}My open times:
        </td>
      </tr>`);

    // Slot buttons
    const slotCells = slots.map((slot) => {
      const href = `${baseHref}?date=${slot.isoDate}&time=${slot.isoTime}`;
      return `<td style="padding-right:6px;padding-bottom:4px;">
          <a href="${href}" style="display:inline-block;padding:5px 10px;font-size:11px;color:${color};border:1px solid ${color};border-radius:4px;text-decoration:none;font-family:Arial,Helvetica,sans-serif;white-space:nowrap;">${slot.date} · ${slot.time}</a>
        </td>`;
    }).join("");

    rows.push(`
      <tr>
        <td>
          <table cellpadding="0" cellspacing="0" border="0"><tr>${slotCells}</tr></table>
        </td>
      </tr>`);

    // "See all times" link
    rows.push(`
      <tr>
        <td style="font-size:11px;padding-top:1px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${baseHref}" style="color:${color};text-decoration:none;">See all times →</a>
        </td>
      </tr>`);
  }

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">${rows.join("")}\n</table>`;
}

function generateButtonHtml(f: SignatureProfile, t: SignatureToggles): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  if (t.showLogo && f.logo) {
    rows.push(`
      <tr>
        <td style="padding-bottom:4px;">
          <img src="${f.logo}" alt="${f.brandName}" width="60" style="display:block;border:0;max-width:60px;height:auto;" />
        </td>
      </tr>`);
  }

  if (f.fullName) {
    rows.push(`
      <tr>
        <td style="font-size:15px;font-weight:bold;color:#1a1a1a;line-height:1.3;font-family:Arial,Helvetica,sans-serif;">
          ${f.fullName}
        </td>
      </tr>`);
  }

  const titleLine = [f.title, f.brandName].filter(Boolean).join(" · ");
  if (titleLine) {
    rows.push(`
      <tr>
        <td style="font-size:14px;color:#1a1a1a;line-height:1.3;padding-bottom:3px;font-family:Arial,Helvetica,sans-serif;">
          ${titleLine}
        </td>
      </tr>`);
  }

  if (f.website) {
    const href = f.website.startsWith("http") ? f.website : `https://${f.website}`;
    const display = f.website.replace(/^https?:\/\//, "");
    rows.push(`
      <tr>
        <td style="font-size:13px;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">${display}</a>
        </td>
      </tr>`);
  }

  if (f.slogan) {
    rows.push(`
      <tr>
        <td style="font-size:12px;color:${color};font-style:italic;line-height:1.3;padding-bottom:2px;font-family:Arial,Helvetica,sans-serif;">
          ${f.slogan}
        </td>
      </tr>`);
  }

  // CTA button
  if (t.showBookingLink && f.bookingLink) {
    const href = f.bookingLink.startsWith("http") ? f.bookingLink : `https://${f.bookingLink}`;
    const btnText = f.bookingText || "Book a Meeting";
    const displayText = t.showSlotIt ? btnText : btnText.replace(/\s*(?:with |on )?SlotIt/gi, "");
    const slotItIcon = t.showSlotIt
      ? `<img src="${SLOTIT_MARK}" alt="" width="13" height="13" style="display:inline;vertical-align:middle;border:0;margin-right:5px;" />`
      : "";
    rows.push(`
      <tr>
        <td style="padding-top:8px;">
          <a href="${href}" style="display:inline-block;padding:8px 18px;background-color:${color};color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;border-radius:6px;font-family:Arial,Helvetica,sans-serif;">${slotItIcon}<span style="vertical-align:middle;">${displayText}</span></a>
        </td>
      </tr>`);
  }

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">${rows.join("")}\n</table>`;
}

// ---------------------------------------------------------------------------
// Toggle Switch component
// ---------------------------------------------------------------------------

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 cursor-pointer select-none" onClick={() => onChange(!checked)}>
      <span
        className={`flex items-center justify-center w-5 h-5 rounded transition-colors ${
          checked ? "bg-emerald-600 text-white" : "border-2 border-muted-foreground/40"
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5" />}
      </span>
      <span className="text-sm text-foreground">{label}</span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// Editable field row
// ---------------------------------------------------------------------------

function EditField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2.5 py-1.5 text-sm rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Style Tab Button
// ---------------------------------------------------------------------------

const STYLE_OPTIONS: { value: SignatureStyle; label: string; icon: typeof AlignLeft }[] = [
  { value: "simple", label: "Simple", icon: AlignLeft },
  { value: "with-times", label: "With times", icon: Clock },
  { value: "button", label: "Button", icon: MousePointerClick },
];

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function EmailSignature() {
  const { user, profile } = useAuth();

  const [brands, setBrands] = useState<BrandMeta[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [sigProfile, setSigProfile] = useState<SignatureProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState<"html" | "rich" | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<SignatureProfile | null>(null);
  const [saving, setSaving] = useState(false);

  // Signature style & toggles
  const [style, setStyle] = useState<SignatureStyle>("simple");
  const [toggles, setToggles] = useState<SignatureToggles>({
    showLogo: true,
    showBookingLink: true,
    showSlotIt: true,
  });

  // Time slots for "with-times" style
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Gmail upload state
  const [uploading, setUploading] = useState(false);

  // Brand dropdown
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);

  // Brand IDs from profile
  const brandIds = useMemo(() => {
    if (!profile) return [];
    const ids = new Set<string>();
    if (profile.brandId) ids.add(profile.brandId);
    if (profile.brands?.length) {
      for (const b of profile.brands) {
        if (b) ids.add(b);
      }
    }
    return Array.from(ids);
  }, [profile?.brandId, profile?.brands]);

  // Load brand pills from cache
  useEffect(() => {
    if (!user || brandIds.length === 0) return;
    let cancelled = false;

    (async () => {
      try {
        const cached = loadCachedBrands(user.uid);
        if (!cancelled && cached?.brands?.length) {
          const brandIdSet = new Set(brandIds);
          const filtered = cached.brands.filter((b) => brandIdSet.has(b.slug));
          setBrands(
            filtered.length > 0
              ? filtered
              : brandIds.map((id) => ({ slug: id, displayName: id, logo: "", role: "" })),
          );
        } else if (!cancelled) {
          setBrands(brandIds.map((id) => ({ slug: id, displayName: id, logo: "", role: "" })));
        }
      } catch {
        if (!cancelled) {
          setBrands(brandIds.map((id) => ({ slug: id, displayName: id, logo: "", role: "" })));
        }
      }
      if (!cancelled && !selectedSlug) {
        setSelectedSlug(brandIds[0]);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, brandIds.join(",")]);

  // Load saved settings from server
  useEffect(() => {
    if (!user || !selectedSlug) return;
    let cancelled = false;

    (async () => {
      try {
        const settings = await getSignatureSettings();
        if (cancelled) return;
        const brandSettings = settings[selectedSlug];
        if (brandSettings) {
          setStyle((brandSettings.style as SignatureStyle) || "simple");
          setToggles({
            showLogo: brandSettings.showLogo !== false,
            showBookingLink: brandSettings.showBookingLink !== false,
            showSlotIt: brandSettings.showSlotIt !== false,
          });
        }
      } catch {
        // Settings not saved yet, use defaults
      }
    })();

    return () => { cancelled = true; };
  }, [user, selectedSlug]);

  // Load signature profile when brand changes
  useEffect(() => {
    if (!user || !selectedSlug) return;
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    setEditDraft(null);

    (async () => {
      try {
        const cached = loadSignature(user.uid, selectedSlug);
        if (cancelled) return;

        if (cached) {
          setSigProfile(cached);
          setLoading(false);
        } else {
          await doSync(selectedSlug, null, cancelled);
          if (!cancelled) setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load signature:", err);
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedSlug]);

  // Fetch time slots when "with-times" is selected
  useEffect(() => {
    if (style !== "with-times") return;
    let cancelled = false;
    setLoadingSlots(true);

    (async () => {
      try {
        const headers = authHeaders();
        const [availRes, etRes] = await Promise.all([
          fetch("/api/meetings/availability", { headers }),
          fetch("/api/meetings/event-types", { headers }),
        ]);

        if (cancelled) return;

        const availData = availRes.ok ? await availRes.json() : { rules: [] };
        const etData = etRes.ok ? await etRes.json() : { eventTypes: [] };

        const rules: AvailabilityRule[] = availData.rules || availData.availability || [];
        const eventTypes: EventType[] = etData.eventTypes || etData.types || [];

        const slots = computeNextSlots(rules, eventTypes, 3);
        if (!cancelled) setTimeSlots(slots);
      } catch (err) {
        console.error("Failed to load time slots:", err);
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    })();

    return () => { cancelled = true; };
  }, [style]);

  // Shared sync function
  const doSync = useCallback(
    async (slug: string, existing: SignatureProfile | null, cancelled?: boolean) => {
      if (!user) return;

      let blogMeta: BrandMeta = { slug, displayName: slug, logo: "", role: "" };

      try {
        const blogs = await fetchUserBlogs();
        const blog = blogs.find((b) => b.slug === slug);
        if (blog) {
          blogMeta = {
            slug,
            displayName: blog.displayName || slug,
            logo: blog.logo || "",
            role: blog.role || "",
          };
        }

        const allMetas: BrandMeta[] = brandIds.map((id) => {
          const b = blogs.find((bl) => bl.slug === id);
          return { slug: id, displayName: b?.displayName || id, logo: b?.logo || "", role: b?.role || "" };
        });
        if (!cancelled) setBrands(allMetas);
        saveCachedBrands(user.uid, { brands: allMetas, lastSynced: Date.now() });
      } catch { /* blog lookup failed */ }

      const bookingSlug = slug || profile?.username || null;
      const synced = await syncFromBrandApi(
        slug, existing, profile?.displayName || "",
        bookingSlug, blogMeta.displayName, blogMeta.role, blogMeta.logo,
      );
      if (!cancelled) setSigProfile(synced);
      saveSignatureLocal(user.uid, slug, synced);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, profile, brandIds.join(",")],
  );

  const handleRefresh = useCallback(async () => {
    if (!user || !selectedSlug || syncing) return;
    setSyncing(true);
    setEditing(false);
    setEditDraft(null);
    try {
      await doSync(selectedSlug, sigProfile);
      toast.success("Synced from brand");
    } catch (err) {
      console.error("Refresh failed:", err);
      toast.error("Failed to sync");
    } finally {
      setSyncing(false);
    }
  }, [user, selectedSlug, sigProfile, syncing, doSync]);

  const handleEditToggle = useCallback(() => {
    if (editing) {
      setEditing(false);
      setEditDraft(null);
    } else if (sigProfile) {
      setEditDraft({ ...sigProfile });
      setEditing(true);
    }
  }, [editing, sigProfile]);

  const handleSaveEdits = useCallback(async () => {
    if (!user || !selectedSlug || !editDraft) return;
    setSaving(true);
    try {
      saveSignatureLocal(user.uid, selectedSlug, editDraft);
      setSigProfile(editDraft);
      setEditing(false);
      setEditDraft(null);
      toast.success("Signature updated");
    } catch (err) {
      console.error("Save failed:", err);
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }, [user, selectedSlug, editDraft]);

  const updateDraftField = useCallback(
    (field: keyof SignatureProfile, value: string) => {
      setEditDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
    },
    [],
  );

  // Generate HTML based on current style
  const signatureHtml = useMemo(() => {
    const raw = editing && editDraft ? editDraft : sigProfile;
    if (!raw) return "";
    // Always derive booking link from the selected brand slug
    const src = { ...raw, bookingLink: selectedSlug ? `slotitnow.com/${selectedSlug}` : raw.bookingLink };
    switch (style) {
      case "with-times":
        return generateWithTimesHtml(src, toggles, timeSlots);
      case "button":
        return generateButtonHtml(src, toggles);
      case "simple":
      default:
        return generateSimpleHtml(src, toggles);
    }
  }, [sigProfile, editing, editDraft, style, toggles, timeSlots, selectedSlug]);

  // Copy handlers
  const copyRichSignature = useCallback(async () => {
    if (!signatureHtml) return;
    try {
      const blob = new Blob([signatureHtml], { type: "text/html" });
      const textBlob = new Blob([signatureHtml], { type: "text/plain" });
      await navigator.clipboard.write([
        new ClipboardItem({ "text/html": blob, "text/plain": textBlob }),
      ]);
      setCopied("rich");
      toast.success("Signature copied!");
      setTimeout(() => setCopied(null), 2000);
    } catch {
      await navigator.clipboard.writeText(signatureHtml);
      setCopied("rich");
      toast.success("HTML copied");
      setTimeout(() => setCopied(null), 2000);
    }
  }, [signatureHtml]);

  const copyHtmlSource = useCallback(async () => {
    if (!signatureHtml) return;
    await navigator.clipboard.writeText(signatureHtml);
    setCopied("html");
    toast.success("HTML source copied");
    setTimeout(() => setCopied(null), 2000);
  }, [signatureHtml]);

  // Gmail upload
  const handleUploadGmail = useCallback(async () => {
    if (!signatureHtml || !selectedSlug || uploading) return;
    setUploading(true);
    try {
      const result = await uploadGmailSignature(signatureHtml, selectedSlug);
      toast.success(`Signature uploaded to Gmail (${result.sendAsEmail})`);

      // Also save settings to server
      await saveSignatureSettings({
        brandSlug: selectedSlug,
        style,
        showLogo: toggles.showLogo,
        showBookingLink: toggles.showBookingLink,
        showSlotIt: toggles.showSlotIt,
        signatureHtml,
      }).catch(() => { /* non-critical */ });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("Gmail not connected")) {
        toast.error("Gmail not connected. Go to Settings → Integrations to connect.");
      } else if (msg.includes("permission not granted")) {
        toast.error("Gmail signature permission not granted. Disconnect and reconnect Gmail to grant the new permission.");
      } else {
        toast.error(`Upload failed: ${msg}`);
      }
    } finally {
      setUploading(false);
    }
  }, [signatureHtml, selectedSlug, uploading, style, toggles]);

  // Auto-save settings when style/toggles change
  useEffect(() => {
    if (!selectedSlug || !sigProfile || loading) return;
    const timer = setTimeout(() => {
      saveSignatureSettings({
        brandSlug: selectedSlug,
        style,
        showLogo: toggles.showLogo,
        showBookingLink: toggles.showBookingLink,
        showSlotIt: toggles.showSlotIt,
        signatureHtml,
      }).catch(() => { /* non-critical */ });
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style, toggles, selectedSlug]);

  if (!user) return null;

  const selectedBrand = brands.find((b) => b.slug === selectedSlug) || brands[0];

  return (
    <div className="bg-card border border-border rounded-xl p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/20 flex items-center justify-center">
            <Mail className="w-5 h-5 text-emerald-500" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Email signature</h3>
            <p className="text-sm text-muted-foreground">Every email you send becomes a way to book you.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {sigProfile && !loading && (
            <button
              onClick={handleEditToggle}
              className={`p-1.5 transition rounded-md hover:bg-muted ${
                editing ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
              title={editing ? "Cancel editing" : "Edit signature"}
            >
              {editing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={handleRefresh}
            disabled={syncing || loading}
            className="p-1.5 text-muted-foreground hover:text-foreground transition disabled:opacity-50 rounded-md hover:bg-muted"
            title="Sync from brand settings"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={copyHtmlSource}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-full border border-border text-foreground hover:bg-muted transition"
          >
            {copied === "html" ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Code className="w-3.5 h-3.5" />}
            Copy HTML
          </button>
          <button
            onClick={copyRichSignature}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-full border border-border text-foreground hover:bg-muted transition"
          >
            {copied === "rich" ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
            Copy signature
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : sigProfile ? (
        <div>
          {/* Brand + Style two-column row */}
          <div className="grid grid-cols-2 gap-6 mb-2">
            {/* Brand selector */}
            <div>
              <span className="text-sm font-medium text-muted-foreground mb-2 block">Brand</span>
              <div className="relative">
                <button
                  onClick={() => brands.length > 1 && setBrandDropdownOpen(!brandDropdownOpen)}
                  className="flex items-center w-full gap-3 px-3 py-2.5 rounded-xl border border-border bg-background hover:bg-muted/50 transition"
                >
                  {(sigProfile?.logo || selectedBrand?.logo) && (
                    <img src={sigProfile?.logo || selectedBrand?.logo} alt="" className="w-8 h-8 rounded-lg object-contain bg-muted" />
                  )}
                  <div className="flex-1 text-left min-w-0">
                    <div className="text-sm font-semibold truncate">{sigProfile?.brandName || selectedBrand?.displayName || selectedSlug}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {sigProfile?.website || `slotitnow.com/${selectedSlug}`}
                    </div>
                  </div>
                  {brands.length > 1 && (
                    <>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">{brands.length} brands</span>
                      <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${brandDropdownOpen ? "rotate-180" : ""}`} />
                    </>
                  )}
                </button>
                {brandDropdownOpen && brands.length > 1 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-lg z-10 py-1 max-h-60 overflow-auto">
                    {brands.map((brand) => (
                      <button
                        key={brand.slug}
                        onClick={() => {
                          setSelectedSlug(brand.slug);
                          setBrandDropdownOpen(false);
                        }}
                        className={`flex items-center gap-3 w-full px-3 py-2 text-left hover:bg-muted transition ${
                          brand.slug === selectedSlug ? "bg-muted" : ""
                        }`}
                      >
                        {brand.logo && (
                          <img src={brand.logo} alt="" className="w-6 h-6 rounded-md object-contain" />
                        )}
                        <span className="text-sm font-medium truncate">{brand.displayName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Name, title and logo come from this brand.{" "}
                <a href="/brand" className="underline hover:text-foreground">Edit brand</a>
              </p>
            </div>

            {/* Style selector */}
            <div>
              <span className="text-sm font-medium text-muted-foreground mb-2 block">Style</span>
              <div className="flex w-full gap-1 p-1.5 bg-zinc-800 rounded-xl">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setStyle(opt.value)}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      style === opt.value
                        ? "bg-amber-600 text-white shadow-md"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {style === "with-times" && (
                <p className="text-xs text-muted-foreground mt-2">Your next three open times, one click to book.</p>
              )}
              {style === "button" && (
                <p className="text-xs text-muted-foreground mt-2">A single call-to-action button to book with you.</p>
              )}
            </div>
          </div>

          {/* Preview section */}
          <div className="flex items-center justify-between mt-4 mb-2">
            <span className="text-sm font-medium text-foreground">Preview</span>
            <span className="text-xs text-muted-foreground">How it looks in Gmail</span>
          </div>

          {/* Preview card */}
          <div className="relative bg-white rounded-lg border border-amber-200/40 p-5 overflow-auto group mb-4">
            {/* Copy icons — top right */}
            <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition">
              <button
                onClick={copyRichSignature}
                className="p-1.5 rounded-md bg-white/90 border border-gray-200 hover:bg-gray-100 transition"
                title="Copy signature"
              >
                {copied === "rich" ? (
                  <Check className="w-3.5 h-3.5 text-green-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-gray-500" />
                )}
              </button>
              <button
                onClick={copyHtmlSource}
                className="p-1.5 rounded-md bg-white/90 border border-gray-200 hover:bg-gray-100 transition"
                title="Copy HTML source"
              >
                {copied === "html" ? (
                  <Check className="w-3.5 h-3.5 text-green-600" />
                ) : (
                  <Code className="w-3.5 h-3.5 text-gray-500" />
                )}
              </button>
            </div>

            {style === "with-times" && loadingSlots ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading available times…
              </div>
            ) : null}

            <div dangerouslySetInnerHTML={{ __html: signatureHtml }} />
          </div>

          {/* Checkbox controls */}
          <div className="flex flex-wrap gap-x-6 gap-y-2 mb-6">
            <Checkbox
              label="Show logo"
              checked={toggles.showLogo}
              onChange={(v) => setToggles((p) => ({ ...p, showLogo: v }))}
            />
            <Checkbox
              label="Show booking link line"
              checked={toggles.showBookingLink}
              onChange={(v) => setToggles((p) => ({ ...p, showBookingLink: v }))}
            />
            <Checkbox
              label='Show "Schedule with SlotIt"'
              checked={toggles.showSlotIt}
              onChange={(v) => setToggles((p) => ({ ...p, showSlotIt: v }))}
            />
          </div>

          {/* Add to Gmail section */}
          <div className="flex items-center justify-between border-t border-border pt-5">
            <div>
              <h4 className="text-sm font-bold">Add it to Gmail in one click</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                We set it as your Gmail signature. Using another email app? Copy and paste it.
              </p>
            </div>
            <button
              onClick={handleUploadGmail}
              disabled={uploading || !signatureHtml}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-full bg-amber-600 text-white hover:bg-amber-700 transition disabled:opacity-50 whitespace-nowrap"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4" />
              )}
              Upload signature to Gmail
            </button>
          </div>

          {/* Edit fields */}
          {editing && editDraft && (
            <div className="mt-4 space-y-3 border-t border-border pt-4">
              <EditField label="Full Name" value={editDraft.fullName} onChange={(v) => updateDraftField("fullName", v)} />
              <EditField label="Title" value={editDraft.title} onChange={(v) => updateDraftField("title", v)} />
              <EditField label="Brand Name" value={editDraft.brandName} onChange={(v) => updateDraftField("brandName", v)} />
              <EditField label="Website" value={editDraft.website} onChange={(v) => updateDraftField("website", v)} />
              <EditField label="Slogan" value={editDraft.slogan} onChange={(v) => updateDraftField("slogan", v)} />
              <EditField label="Logo URL" value={editDraft.logo} onChange={(v) => updateDraftField("logo", v)} />
              <EditField label="Primary Color" value={editDraft.primaryColor} onChange={(v) => updateDraftField("primaryColor", v)} />
              <EditField label="Booking Link" value={editDraft.bookingLink} onChange={(v) => updateDraftField("bookingLink", v)} />
              <EditField label="Booking Text" value={editDraft.bookingText} onChange={(v) => updateDraftField("bookingText", v)} />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={handleEditToggle}
                  className="px-3 py-1.5 text-sm rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdits}
                  disabled={saving}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-8 text-muted-foreground text-sm">
          <p>No signature data yet.</p>
          <button onClick={handleRefresh} className="mt-2 text-primary hover:underline">
            Sync from Brand
          </button>
        </div>
      )}
    </div>
  );
}
