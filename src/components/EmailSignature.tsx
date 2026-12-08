"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";

import { fetchBrandData, fetchUserBlogs } from "@/lib/api/brand";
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
  lastSynced: number;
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
// LocalStorage helpers (replaces Firestore cache)
// ---------------------------------------------------------------------------

function loadSignature(
  uid: string,
  brandSlug: string,
): SignatureProfile | null {
  try {
    const raw = localStorage.getItem(`sig:${uid}:${brandSlug}`);
    return raw ? (JSON.parse(raw) as SignatureProfile) : null;
  } catch { return null; }
}

function saveSignature(
  uid: string,
  brandSlug: string,
  profile: SignatureProfile,
): void {
  localStorage.setItem(`sig:${uid}:${brandSlug}`, JSON.stringify(profile));
}

function loadCachedBrands(uid: string): CachedBrands | null {
  try {
    const raw = localStorage.getItem(`sig:${uid}:__brands__`);
    return raw ? (JSON.parse(raw) as CachedBrands) : null;
  } catch { return null; }
}

function saveCachedBrands(
  uid: string,
  data: CachedBrands,
): void {
  localStorage.setItem(`sig:${uid}:__brands__`, JSON.stringify(data));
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
      existing?.bookingLink ||
      (brand.bookingLink as string) ||
      (bookingSlug ? `slotitnow.com/${bookingSlug}` : ""),
    bookingText:
      existing?.bookingText ||
      (brand.bookingText as string) ||
      "Schedule with SlotIt",
    lastSynced: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// HTML Signature Generator (table-based, tight spacing)
// ---------------------------------------------------------------------------

const SLOTIT_MARK = "https://slotitnow.com/mark-light.svg";

function generateSignatureHtml(f: SignatureProfile): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  if (f.logo) {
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

  const titleLine = [f.title, f.brandName].filter(Boolean).join(" ");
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

  if (f.bookingLink) {
    const href = f.bookingLink.startsWith("http")
      ? f.bookingLink
      : `https://${f.bookingLink}`;
    const text = f.bookingText || "Schedule with SlotIt";
    // Render "SlotIt" in brand colors: "Slot" dark, "It" amber
    const styledText = text.replace(
      /SlotIt/g,
      '<span style="font-weight:700;color:#1a1a1a;">Slot</span><span style="font-weight:700;color:#c8a251;">It</span>'
    );
    rows.push(`
      <tr>
        <td style="padding-top:4px;border-top:1px solid #e5e5e5;line-height:1.3;font-size:13px;font-family:Arial,Helvetica,sans-serif;">
          <a href="${href}" style="color:${color};text-decoration:none;"><img src="${SLOTIT_MARK}" alt="SlotIt" width="14" height="14" style="display:inline;vertical-align:middle;border:0;margin-right:4px;" /><span style="vertical-align:middle;">${styledText}</span></a>
        </td>
      </tr>`);
  }

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">${rows.join("")}\n</table>`;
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

  // Only the user's linked brands — profile.brandId + profile.brands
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

  // Load brand pills from Firestore cache (no API call)
  useEffect(() => {
    if (!user || brandIds.length === 0) return;
    let cancelled = false;

    (async () => {
      try {
        const cached = await loadCachedBrands(user.uid);
        if (!cancelled && cached?.brands?.length) {
          // Filter cached brands to only those in brandIds — avoids stale
          // cache showing brands the user no longer has access to.
          const brandIdSet = new Set(brandIds);
          const filtered = cached.brands.filter((b) => brandIdSet.has(b.slug));
          setBrands(
            filtered.length > 0
              ? filtered
              : brandIds.map((id) => ({ slug: id, displayName: id, logo: "", role: "" })),
          );
        } else if (!cancelled) {
          setBrands(
            brandIds.map((id) => ({
              slug: id,
              displayName: id,
              logo: "",
              role: "",
            })),
          );
        }
      } catch {
        if (!cancelled) {
          setBrands(
            brandIds.map((id) => ({
              slug: id,
              displayName: id,
              logo: "",
              role: "",
            })),
          );
        }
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

  // Load signature from Firestore when brand changes (no API call)
  useEffect(() => {
    if (!user || !selectedSlug) return;
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    setEditDraft(null);

    (async () => {
      try {
        const cached = await loadSignature(user.uid, selectedSlug);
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

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedSlug]);

  // Shared sync function (calls APIs, caches everything)
  const doSync = useCallback(
    async (
      slug: string,
      existing: SignatureProfile | null,
      cancelled?: boolean,
    ) => {
      if (!user) return;

      let blogMeta: BrandMeta = {
        slug,
        displayName: slug,
        logo: "",
        role: "",
      };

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
          return {
            slug: id,
            displayName: b?.displayName || id,
            logo: b?.logo || "",
            role: b?.role || "",
          };
        });
        if (!cancelled) setBrands(allMetas);
        await saveCachedBrands(user.uid, {
          brands: allMetas,
          lastSynced: Date.now(),
        });
      } catch {
        // blog lookup failed
      }

      const bookingSlug = profile?.brandId || profile?.username || null;
      const synced = await syncFromBrandApi(
        slug,
        existing,
        profile?.displayName || "",
        bookingSlug,
        blogMeta.displayName,
        blogMeta.role,
        blogMeta.logo,
      );
      if (!cancelled) setSigProfile(synced);
      await saveSignature(user.uid, slug, synced);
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
      await saveSignature(user.uid, selectedSlug, editDraft);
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

  const signatureHtml = useMemo(
    () => {
      const src = editing && editDraft ? editDraft : sigProfile;
      return src ? generateSignatureHtml(src) : "";
    },
    [sigProfile, editing, editDraft],
  );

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

  if (!user) return null;

  return (
    <div className="bg-card border border-border rounded-xl p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Mail className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-semibold">Email Signature</h3>
        </div>
        <div className="flex items-center gap-1">
          {sigProfile && !loading && (
            <button
              onClick={handleEditToggle}
              className={`p-1.5 transition rounded-md hover:bg-muted ${
                editing
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title={editing ? "Cancel editing" : "Edit signature"}
            >
              {editing ? (
                <X className="w-4 h-4" />
              ) : (
                <Pencil className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            onClick={handleRefresh}
            disabled={syncing || loading}
            className="p-1.5 text-muted-foreground hover:text-foreground transition disabled:opacity-50 rounded-md hover:bg-muted"
            title="Sync from brand settings"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Brand pills */}
      {brands.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-3">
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
        <div>
          {/* Preview card with copy icons top-right */}
          <div className="relative bg-white rounded-lg border border-border p-4 overflow-auto group">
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

            <div dangerouslySetInnerHTML={{ __html: signatureHtml }} />
          </div>

          {/* Edit fields — shown when editing */}
          {editing && editDraft && (
            <div className="mt-4 space-y-3">
              <EditField
                label="Full Name"
                value={editDraft.fullName}
                onChange={(v) => updateDraftField("fullName", v)}
              />
              <EditField
                label="Title"
                value={editDraft.title}
                onChange={(v) => updateDraftField("title", v)}
              />
              <EditField
                label="Brand Name"
                value={editDraft.brandName}
                onChange={(v) => updateDraftField("brandName", v)}
              />
              <EditField
                label="Website"
                value={editDraft.website}
                onChange={(v) => updateDraftField("website", v)}
              />
              <EditField
                label="Slogan"
                value={editDraft.slogan}
                onChange={(v) => updateDraftField("slogan", v)}
              />
              <EditField
                label="Logo URL"
                value={editDraft.logo}
                onChange={(v) => updateDraftField("logo", v)}
              />
              <EditField
                label="Primary Color"
                value={editDraft.primaryColor}
                onChange={(v) => updateDraftField("primaryColor", v)}
              />
              <EditField
                label="Booking Link"
                value={editDraft.bookingLink}
                onChange={(v) => updateDraftField("bookingLink", v)}
              />
              <EditField
                label="Booking Text"
                value={editDraft.bookingText}
                onChange={(v) => updateDraftField("bookingText", v)}
              />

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
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save
                </button>
              </div>
            </div>
          )}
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
