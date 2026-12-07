"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { doc, getDoc, setDoc } from "firebase/firestore/lite";
import { db } from "@/lib/firestore";
import { fetchBrandData, fetchUserBlogs, type BrandData } from "@/lib/api/brand";
import {
  Copy,
  Code,
  Check,
  Pencil,
  Save,
  X,
  Loader2,
  Mail,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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
  lastSynced: number; // timestamp
}

// ---------------------------------------------------------------------------
// Firestore helpers
// ---------------------------------------------------------------------------

function sigDocRef(uid: string, brandSlug: string) {
  return doc(db, "users", uid, "signatures", brandSlug);
}

async function loadSignatureFromFirestore(
  uid: string,
  brandSlug: string,
): Promise<SignatureProfile | null> {
  const snap = await getDoc(sigDocRef(uid, brandSlug));
  if (!snap.exists()) return null;
  return snap.data() as SignatureProfile;
}

async function saveSignatureToFirestore(
  uid: string,
  brandSlug: string,
  profile: SignatureProfile,
): Promise<void> {
  await setDoc(sigDocRef(uid, brandSlug), profile, { merge: true });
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
  let brand: BrandData = {};
  try {
    brand = await fetchBrandData(brandSlug);
  } catch (err) {
    console.error("Brand API fetch failed:", err);
  }

  const website = brand.websiteUrl || brand.website || brand.url || "";

  return {
    logo: brand.logo || blogLogo || existing?.logo || "",
    brandName: blogDisplayName || existing?.brandName || brandSlug,
    website,
    slogan: brand.slogan || existing?.slogan || "",
    primaryColor: brand.primaryColor || existing?.primaryColor || "#E39C43",
    fullName: existing?.fullName || brand.signatureName || displayName,
    title: existing?.title || brand.signatureTitle || blogRole || "",
    bookingLink:
      existing?.bookingLink ||
      brand.bookingLink ||
      (bookingSlug ? `slotitnow.com/${bookingSlug}` : ""),
    bookingText: existing?.bookingText || brand.bookingText || "Book a time with me",
    lastSynced: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// HTML Signature Generator (table-based for email clients)
// ---------------------------------------------------------------------------

function generateSignatureHtml(f: SignatureProfile): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  // Logo
  if (f.logo) {
    rows.push(`
      <tr>
        <td style="padding-bottom:10px;">
          <img src="${f.logo}" alt="${f.brandName}" width="60" style="display:block;border:0;max-width:60px;height:auto;" />
        </td>
      </tr>`);
  }

  // Name (bold)
  if (f.fullName) {
    rows.push(`
      <tr>
        <td style="font-size:15px;font-weight:bold;color:#1a1a1a;padding-bottom:1px;font-family:Arial,Helvetica,sans-serif;">
          ${f.fullName}
        </td>
      </tr>`);
  }

  // Title + Brand name on same line
  const titleLine = [f.title, f.brandName].filter(Boolean).join(" ");
  if (titleLine) {
    rows.push(`
      <tr>
        <td style="font-size:14px;color:#1a1a1a;padding-bottom:6px;font-family:Arial,Helvetica,sans-serif;">
          ${titleLine}
        </td>
      </tr>`);
  }

  // Website (colored link)
  if (f.website) {
    const href = f.website.startsWith("http") ? f.website : `https://${f.website}`;
    const display = f.website.replace(/^https?:\/\//, "");
    rows.push(`
      <tr>
        <td style="font-size:13px;padding-bottom:4px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">${display}</a>
        </td>
      </tr>`);
  }

  // Slogan (colored, italic)
  if (f.slogan) {
    rows.push(`
      <tr>
        <td style="font-size:12px;color:${color};font-style:italic;padding-bottom:4px;font-family:Arial,Helvetica,sans-serif;">
          ${f.slogan}
        </td>
      </tr>`);
  }

  // Booking link (divider above)
  if (f.bookingLink) {
    const href = f.bookingLink.startsWith("http")
      ? f.bookingLink
      : `https://${f.bookingLink}`;
    const text = f.bookingText || "Book a time with me";
    rows.push(`
      <tr>
        <td style="padding-top:6px;border-top:1px solid #e5e5e5;font-size:13px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;">📅 ${text}</a>
        </td>
      </tr>`);
  }

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">${rows.join("")}\n</table>`;
}

// ---------------------------------------------------------------------------
// Inline Editable Field
// ---------------------------------------------------------------------------

function InlineEdit({
  label,
  value,
  onSave,
  placeholder,
}: {
  label: string;
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  if (!editing) {
    return (
      <div className="flex items-center gap-2 group">
        <span className="text-xs text-muted-foreground w-24 shrink-0">
          {label}
        </span>
        <span className="text-sm truncate flex-1">
          {value || (
            <span className="text-muted-foreground italic">
              {placeholder || "Not set"}
            </span>
          )}
        </span>
        <button
          onClick={() => setEditing(true)}
          className="p-1 opacity-0 group-hover:opacity-100 transition hover:bg-muted rounded"
        >
          <Pencil className="w-3 h-3 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground w-24 shrink-0">
        {label}
      </span>
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            onSave(draft);
            setEditing(false);
          }
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        placeholder={placeholder}
        className="flex-1 text-sm bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
      />
      <button
        onClick={() => {
          onSave(draft);
          setEditing(false);
        }}
        className="p-1 hover:bg-muted rounded text-primary"
      >
        <Save className="w-3 h-3" />
      </button>
      <button
        onClick={() => {
          setDraft(value);
          setEditing(false);
        }}
        className="p-1 hover:bg-muted rounded text-muted-foreground"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Brand Pill
// ---------------------------------------------------------------------------

interface BrandInfo {
  slug: string;
  displayName: string;
  logo: string;
  role: string;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function EmailSignature() {
  const { user, profile } = useAuth();

  const [brands, setBrands] = useState<BrandInfo[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [sigProfile, setSigProfile] = useState<SignatureProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState<"html" | "rich" | null>(null);

  // Build brand list from profile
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

  // Fetch blog metadata for brand pills (display names, logos) — once
  useEffect(() => {
    if (!user || brandIds.length === 0) return;
    let cancelled = false;

    (async () => {
      try {
        const blogs = await fetchUserBlogs();
        if (cancelled) return;
        // Map brand IDs to blog metadata
        const mapped: BrandInfo[] = brandIds.map((id) => {
          const blog = blogs.find(
            (b: { slug: string }) => b.slug === id,
          );
          return {
            slug: id,
            displayName: blog?.displayName || id,
            logo: blog?.logo || "",
            role: blog?.role || "",
          };
        });
        setBrands(mapped);
      } catch {
        // Fallback: use brand IDs as names
        setBrands(
          brandIds.map((id) => ({ slug: id, displayName: id, logo: "", role: "" })),
        );
      }
      if (!cancelled && !selectedSlug) {
        setSelectedSlug(brandIds[0]);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, brandIds.join(",")]);

  // Load signature from Firestore when brand changes
  useEffect(() => {
    if (!user || !selectedSlug) return;
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const cached = await loadSignatureFromFirestore(user.uid, selectedSlug);
        if (cancelled) return;

        if (cached) {
          setSigProfile(cached);
          setLoading(false);
        } else {
          // First time — sync from brand API
          const brandInfo = brands.find((b) => b.slug === selectedSlug);
          const bookingSlug = profile?.brandId || profile?.username || null;
          const synced = await syncFromBrandApi(
            selectedSlug,
            null,
            profile?.displayName || "",
            bookingSlug,
            brandInfo?.displayName || selectedSlug,
            brandInfo?.role || "",
            brandInfo?.logo || "",
          );
          if (cancelled) return;
          setSigProfile(synced);
          // Save to Firestore
          await saveSignatureToFirestore(user.uid, selectedSlug, synced);
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load signature:", err);
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedSlug]);

  // Refresh: re-sync from brand API
  const handleRefresh = useCallback(async () => {
    if (!user || !selectedSlug || syncing) return;
    setSyncing(true);
    try {
      const brandInfo = brands.find((b) => b.slug === selectedSlug);
      const bookingSlug = profile?.brandId || profile?.username || null;
      const synced = await syncFromBrandApi(
        selectedSlug,
        sigProfile,
        profile?.displayName || "",
        bookingSlug,
        brandInfo?.displayName || selectedSlug,
        brandInfo?.role || "",
        brandInfo?.logo || "",
      );
      setSigProfile(synced);
      await saveSignatureToFirestore(user.uid, selectedSlug, synced);
      toast.success("Synced from brand");
    } catch (err) {
      console.error("Refresh failed:", err);
      toast.error("Failed to sync");
    } finally {
      setSyncing(false);
    }
  }, [user, selectedSlug, sigProfile, brands, profile, syncing]);

  // Update a field locally + save to Firestore
  const updateField = useCallback(
    async (key: keyof SignatureProfile, value: string) => {
      if (!user || !selectedSlug || !sigProfile) return;
      const updated = { ...sigProfile, [key]: value };
      setSigProfile(updated);
      try {
        await saveSignatureToFirestore(user.uid, selectedSlug, updated);
        toast.success("Saved");
      } catch {
        toast.error("Failed to save");
      }
    },
    [user, selectedSlug, sigProfile],
  );

  // Generate HTML
  const signatureHtml = useMemo(
    () => (sigProfile ? generateSignatureHtml(sigProfile) : ""),
    [sigProfile],
  );

  // Copy rich HTML signature
  const copyRichSignature = useCallback(async () => {
    if (!signatureHtml) return;
    try {
      const blob = new Blob([signatureHtml], { type: "text/html" });
      const textBlob = new Blob([signatureHtml], { type: "text/plain" });
      await navigator.clipboard.write([
        new ClipboardItem({ "text/html": blob, "text/plain": textBlob }),
      ]);
      setCopied("rich");
      toast.success("Signature copied! Paste into your email client.");
      setTimeout(() => setCopied(null), 2000);
    } catch {
      await navigator.clipboard.writeText(signatureHtml);
      setCopied("rich");
      toast.success("HTML copied to clipboard");
      setTimeout(() => setCopied(null), 2000);
    }
  }, [signatureHtml]);

  // Copy raw HTML
  const copyHtmlSource = useCallback(async () => {
    if (!signatureHtml) return;
    await navigator.clipboard.writeText(signatureHtml);
    setCopied("html");
    toast.success("HTML source copied");
    setTimeout(() => setCopied(null), 2000);
  }, [signatureHtml]);

  if (!user) return null;

  return (
    <div className="bg-card border border-border rounded-xl p-6">
      {/* Header with refresh */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Mail className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-semibold">Email Signature</h3>
        </div>
        <button
          onClick={handleRefresh}
          disabled={syncing || loading}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition disabled:opacity-50"
          title="Refresh from brand settings"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
          />
          Sync from Brand
        </button>
      </div>

      {/* Brand pills */}
      {brands.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {brands.map((brand) => (
            <button
              key={brand.slug}
              onClick={() => setSelectedSlug(brand.slug)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition border ${
                selectedSlug === brand.slug
                  ? "bg-primary/10 border-primary text-primary"
                  : "bg-background border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {brand.logo && (
                <img
                  src={brand.logo}
                  alt=""
                  className="w-4 h-4 rounded-sm object-contain"
                />
              )}
              {brand.displayName}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : sigProfile ? (
        <div className="space-y-4">
          {/* Live preview */}
          <div className="bg-white rounded-lg border border-border p-4 overflow-auto">
            <div dangerouslySetInnerHTML={{ __html: signatureHtml }} />
          </div>

          {/* Editable fields */}
          <div className="space-y-2 py-2">
            <InlineEdit
              label="Full Name"
              value={sigProfile.fullName}
              onSave={(v) => updateField("fullName", v)}
              placeholder="Your name"
            />
            <InlineEdit
              label="Title"
              value={sigProfile.title}
              onSave={(v) => updateField("title", v)}
              placeholder="e.g. CEO, Founder"
            />
            <InlineEdit
              label="Booking Link"
              value={sigProfile.bookingLink}
              onSave={(v) => updateField("bookingLink", v)}
              placeholder="slotitnow.com/username"
            />
            <InlineEdit
              label="Booking Text"
              value={sigProfile.bookingText}
              onSave={(v) => updateField("bookingText", v)}
              placeholder="Book a time with me"
            />
          </div>

          {/* Copy buttons */}
          <div className="flex gap-2">
            <button
              onClick={copyRichSignature}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
            >
              {copied === "rich" ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              Copy Signature
            </button>
            <button
              onClick={copyHtmlSource}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-muted text-foreground text-sm font-medium hover:bg-muted/80 transition"
            >
              {copied === "html" ? (
                <Check className="w-4 h-4" />
              ) : (
                <Code className="w-4 h-4" />
              )}
              Copy HTML
            </button>
          </div>
        </div>
      ) : (
        <div className="text-center py-8 text-muted-foreground text-sm">
          <p>No signature data yet.</p>
          <button
            onClick={handleRefresh}
            className="mt-2 text-primary hover:underline"
          >
            Sync from Brand
          </button>
        </div>
      )}
    </div>
  );
}
