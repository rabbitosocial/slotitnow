"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchUserBlogs,
  fetchBrandData,
  saveBrandData,
  type UserBlog,
  type BrandData,
} from "@/lib/api/brand";
import {
  Copy,
  Code,
  Check,
  Pencil,
  Save,
  X,
  Loader2,
  Mail,
} from "lucide-react";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SignatureFields {
  fullName: string;
  title: string;
  bookingLink: string;
  bookingText: string;
  logo: string;
  website: string;
  slogan: string;
  primaryColor: string;
  brandName: string;
}

// ---------------------------------------------------------------------------
// HTML Signature Generator (table-based for email clients)
// ---------------------------------------------------------------------------

function generateSignatureHtml(f: SignatureFields): string {
  const color = f.primaryColor || "#E39C43";
  const rows: string[] = [];

  // Logo row
  if (f.logo) {
    rows.push(`
      <tr>
        <td style="padding-bottom:10px;">
          <img src="${f.logo}" alt="${f.brandName}" width="60" style="display:block;border:0;max-width:60px;height:auto;" />
        </td>
      </tr>`);
  }

  // Name row (bold)
  if (f.fullName) {
    rows.push(`
      <tr>
        <td style="font-size:15px;font-weight:bold;color:#1a1a1a;padding-bottom:1px;font-family:Arial,Helvetica,sans-serif;">
          ${f.fullName}
        </td>
      </tr>`);
  }

  // Title + Brand name on same line (e.g. "Founder & CEO Rabbito")
  const titleLine = [f.title, f.brandName].filter(Boolean).join(" ");
  if (titleLine) {
    rows.push(`
      <tr>
        <td style="font-size:14px;color:#1a1a1a;padding-bottom:6px;font-family:Arial,Helvetica,sans-serif;">
          ${titleLine}
        </td>
      </tr>`);
  }

  // Website row (colored link, strip protocol for display)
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

  // Slogan row (colored, italic)
  if (f.slogan) {
    rows.push(`
      <tr>
        <td style="font-size:12px;color:${color};font-style:italic;padding-bottom:4px;font-family:Arial,Helvetica,sans-serif;">
          ${f.slogan}
        </td>
      </tr>`);
  }

  // Booking link row (subtle divider above, only if link present)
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
// Main Component
// ---------------------------------------------------------------------------

export default function EmailSignature() {
  const { user, profile } = useAuth();

  const [blogs, setBlogs] = useState<UserBlog[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [brandData, setBrandData] = useState<BrandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<"html" | "rich" | null>(null);

  // Signature field overrides (editable)
  const [overrides, setOverrides] = useState<Partial<SignatureFields>>({});

  // Fetch user blogs on mount
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchUserBlogs();
        if (cancelled) return;
        setBlogs(data);
        // Auto-select first blog or the one matching brandId
        const primary = data.find((b) => b.slug === profile?.brandId) || data[0];
        if (primary) setSelectedSlug(primary.slug);
        else if (profile?.brandId) setSelectedSlug(profile.brandId);
      } catch (err) {
        console.error("Failed to fetch blogs:", err);
        // Fallback: use brand IDs from profile directly
        if (!cancelled) {
          const brandIds = profile?.brands?.length
            ? profile.brands
            : profile?.brandId
              ? [profile.brandId]
              : [];
          if (brandIds.length > 0) {
            const fallbackBlogs: UserBlog[] = brandIds.map((id) => ({
              id,
              slug: id,
              displayName: id,
            }));
            setBlogs(fallbackBlogs);
            setSelectedSlug(brandIds[0]);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profile?.brandId, profile?.brands]);

  // Fetch brand data when selection changes
  useEffect(() => {
    if (!selectedSlug) return;
    let cancelled = false;
    setLoading(true);
    setOverrides({});
    (async () => {
      try {
        const data = await fetchBrandData(selectedSlug);
        if (cancelled) return;
        setBrandData(data);
      } catch (err) {
        console.error("Failed to fetch brand data:", err);
        setBrandData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  // Build signature fields from brand data + overrides
  const selectedBlog = blogs.find((b) => b.slug === selectedSlug);
  const bookingSlug = profile?.brandId || profile?.username;

  const fields: SignatureFields = useMemo(() => {
    const website =
      brandData?.websiteUrl || brandData?.website || brandData?.url || "";
    return {
      fullName:
        overrides.fullName ??
        brandData?.signatureName ??
        profile?.displayName ??
        "",
      title:
        overrides.title ??
        brandData?.signatureTitle ??
        (selectedBlog?.role || ""),
      bookingLink:
        overrides.bookingLink ??
        brandData?.bookingLink ??
        (bookingSlug ? `slotitnow.com/${bookingSlug}` : ""),
      bookingText:
        overrides.bookingText ??
        brandData?.bookingText ??
        "Book a time with me",
      logo: brandData?.logo || "",
      website,
      slogan: brandData?.slogan || "",
      primaryColor: brandData?.primaryColor || "#E39C43",
      brandName: selectedBlog?.displayName || selectedSlug || "",
    };
  }, [brandData, overrides, profile, selectedBlog, selectedSlug, bookingSlug]);

  const signatureHtml = useMemo(() => generateSignatureHtml(fields), [fields]);

  // Save editable fields to brand API
  const saveField = useCallback(
    async (key: keyof SignatureFields, value: string) => {
      if (!selectedSlug) return;
      setOverrides((prev) => ({ ...prev, [key]: value }));

      // Map to brand API field names
      const fieldMap: Record<string, string> = {
        fullName: "signatureName",
        title: "signatureTitle",
        bookingLink: "bookingLink",
        bookingText: "bookingText",
      };

      const apiField = fieldMap[key];
      if (!apiField) return; // logo, website, slogan managed elsewhere

      setSaving(true);
      try {
        await saveBrandData({
          brandId: selectedSlug,
          [apiField]: value,
        });
        toast.success("Saved");
      } catch {
        toast.error("Failed to save");
      } finally {
        setSaving(false);
      }
    },
    [selectedSlug],
  );

  // Copy rich HTML signature
  const copyRichSignature = useCallback(async () => {
    try {
      const blob = new Blob([signatureHtml], { type: "text/html" });
      const textBlob = new Blob([signatureHtml], { type: "text/plain" });
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": blob,
          "text/plain": textBlob,
        }),
      ]);
      setCopied("rich");
      toast.success("Signature copied! Paste into your email client.");
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback
      await navigator.clipboard.writeText(signatureHtml);
      setCopied("rich");
      toast.success("HTML copied to clipboard");
      setTimeout(() => setCopied(null), 2000);
    }
  }, [signatureHtml]);

  // Copy raw HTML source
  const copyHtmlSource = useCallback(async () => {
    await navigator.clipboard.writeText(signatureHtml);
    setCopied("html");
    toast.success("HTML source copied");
    setTimeout(() => setCopied(null), 2000);
  }, [signatureHtml]);

  if (!user) return null;

  return (
    <div className="bg-card border border-border rounded-xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <Mail className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-semibold">Email Signature</h3>
        {saving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
      </div>

      {/* Brand pills */}
      {blogs.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {blogs.map((blog) => (
            <button
              key={blog.slug}
              onClick={() => setSelectedSlug(blog.slug)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition border ${
                selectedSlug === blog.slug
                  ? "bg-primary/10 border-primary text-primary"
                  : "bg-background border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {blog.logo && (
                <img
                  src={blog.logo}
                  alt=""
                  className="w-4 h-4 rounded-sm object-contain"
                />
              )}
              {blog.displayName}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Live preview */}
          <div className="bg-white rounded-lg border border-border p-4 overflow-auto">
            <div dangerouslySetInnerHTML={{ __html: signatureHtml }} />
          </div>

          {/* Editable fields */}
          <div className="space-y-2 py-2">
            <InlineEdit
              label="Full Name"
              value={fields.fullName}
              onSave={(v) => saveField("fullName", v)}
              placeholder="Your name"
            />
            <InlineEdit
              label="Title"
              value={fields.title}
              onSave={(v) => saveField("title", v)}
              placeholder="e.g. CEO, Founder"
            />
            <InlineEdit
              label="Booking Link"
              value={fields.bookingLink}
              onSave={(v) => saveField("bookingLink", v)}
              placeholder="slotitnow.com/username"
            />
            <InlineEdit
              label="Booking Text"
              value={fields.bookingText}
              onSave={(v) => saveField("bookingText", v)}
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
      )}
    </div>
  );
}
