"use client";

import { useState, useEffect } from "react";
import { useBrand } from "@/lib/hooks/use-brand";
import {
  Loader2,
  RefreshCw,
  Save,
  Palette,
  Globe,
  MessageSquare,
  Sparkles,
  Link as LinkIcon,
} from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";

/* ─── Reusable field components ─── */

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  type?: string;
}) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">
          {label}
        </label>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
      />
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

function TextareaField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  rows = 2,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-xs font-medium text-muted-foreground">
          {label}
        </label>
        {maxLength && (
          <span className="text-xs text-muted-foreground">
            {value.length} / {maxLength}
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
      />
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          type="color"
          value={value || "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="w-10 h-10 rounded-lg border border-border cursor-pointer bg-background p-0.5"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#000000"
          className="flex-1 bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent font-mono"
        />
      </div>
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

/* ─── BrandEditor ─── */

interface BrandEditorProps {
  brandId: string;
  brandName?: string;
  isDefault?: boolean;
}

export default function BrandEditor({ brandId, brandName, isDefault }: BrandEditorProps) {
  const {
    brand,
    loading,
    saving,
    error,
    isNew,
    updateField,
    save,
    refresh,
  } = useBrand(brandId);

  const [refreshing, setRefreshing] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");

  // Track unsaved changes by comparing to snapshot
  useEffect(() => {
    if (brand && !initialSnapshot) {
      setInitialSnapshot(JSON.stringify(brand));
    }
  }, [brand, initialSnapshot]);

  useEffect(() => {
    if (brand && initialSnapshot) {
      setHasUnsaved(JSON.stringify(brand) !== initialSnapshot);
    }
  }, [brand, initialSnapshot]);

  async function handleSave() {
    try {
      await save();
      setInitialSnapshot(JSON.stringify(brand));
      setHasUnsaved(false);
      toast.success(isNew ? "Brand created!" : "Brand saved!");
    } catch {
      toast.error("Failed to save brand");
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refresh();
      toast.success("Brand refreshed from server");
      setTimeout(() => {
        setInitialSnapshot("");
        setHasUnsaved(false);
      }, 100);
    } catch {
      toast.error("Failed to refresh brand");
    } finally {
      setRefreshing(false);
    }
  }

  function update(field: string) {
    return (value: string) => updateField(field, value);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error && !brand) {
    return (
      <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-6 text-center">
        <p className="text-sm text-red-600 dark:text-red-400 mb-3">
          Failed to load brand: {error}
        </p>
        <button
          onClick={handleRefresh}
          className="bg-primary text-primary-foreground hover:opacity-90 px-4 py-2 rounded-lg text-sm font-medium transition"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Sub-header with brandId + refresh */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium">{brandName || brandId}</p>
            {isDefault && (
              <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded-full font-medium">
                Default
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground font-mono mt-0.5">
            {brandId}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 border border-border rounded-lg px-4 py-2 text-sm font-medium hover:bg-muted transition shrink-0"
          title="Refresh brand from server"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {isNew && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-5 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">New brand</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              No brand data found. Fill in your details below and hit Save to
              create it.
            </p>
          </div>
        </div>
      )}

      {/* ── IDENTITY ── */}
      <div className="bg-card border border-border rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold">Identity</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Core messaging and positioning.
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-5">
            {brand?.logo ? (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Logo
                </label>
                <div className="flex items-center gap-4">
                  <Image
                    src={brand.logo}
                    alt="Brand logo"
                    width={64}
                    height={64}
                    className="w-16 h-16 rounded-lg object-contain border border-border bg-background p-1"
                  />
                  <div className="flex-1">
                    <Field
                      label=""
                      value={brand.logo}
                      onChange={update("logo")}
                      placeholder="https://example.com/logo.png"
                      hint="URL to your brand logo"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <Field
                label="Logo URL"
                value={brand?.logo || ""}
                onChange={update("logo")}
                placeholder="https://example.com/logo.png"
                hint="URL to your brand logo"
              />
            )}
            <Field
              label="Display Name"
              value={(brand?.name as string) || ""}
              onChange={update("name")}
              placeholder="Your brand display name"
              hint="How your brand name appears publicly (e.g. in booking pages)"
            />
            <Field
              label="Slogan"
              value={brand?.slogan || ""}
              onChange={update("slogan")}
              placeholder="Your brand tagline"
            />
            <TextareaField
              label="Objective"
              value={brand?.objective || ""}
              onChange={update("objective")}
              placeholder="What your brand is trying to achieve"
              rows={3}
              maxLength={500}
            />
            <Field
              label="Target audience"
              value={brand?.target || ""}
              onChange={update("target")}
              placeholder="Who your brand serves"
            />
          </div>
        </div>
      </div>

      {/* ── VOICE & TONE ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0 flex items-start gap-3">
            <MessageSquare className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold">Voice & Tone</h3>
              <p className="text-xs text-muted-foreground mt-1">
                How your brand communicates.
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-5">
            <TextareaField
              label="Voice"
              value={brand?.voice || ""}
              onChange={update("voice")}
              placeholder="Professional, friendly, authoritative..."
              hint="Your brand's personality in communications"
              rows={2}
              maxLength={300}
            />
            <TextareaField
              label="Tone"
              value={brand?.tone || ""}
              onChange={update("tone")}
              placeholder="Warm, confident, approachable..."
              hint="The emotional quality of your messaging"
              rows={2}
              maxLength={300}
            />
          </div>
        </div>
      </div>

      {/* ── COLORS ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0 flex items-start gap-3">
            <Palette className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold">Colors</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Brand colors used across your pages.
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <ColorField
                label="Primary"
                value={brand?.primaryColor || ""}
                onChange={update("primaryColor")}
                hint="Main brand color"
              />
              <ColorField
                label="Secondary"
                value={brand?.secondaryColor || ""}
                onChange={update("secondaryColor")}
                hint="Supporting color"
              />
              <ColorField
                label="Accent"
                value={brand?.accentColor || ""}
                onChange={update("accentColor")}
                hint="Highlight color"
              />
            </div>
            {(brand?.primaryColor ||
              brand?.secondaryColor ||
              brand?.accentColor) && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Preview
                </label>
                <div className="flex gap-2">
                  {brand?.primaryColor && (
                    <div
                      className="w-12 h-12 rounded-lg border border-border"
                      style={{ backgroundColor: brand.primaryColor }}
                      title={`Primary: ${brand.primaryColor}`}
                    />
                  )}
                  {brand?.secondaryColor && (
                    <div
                      className="w-12 h-12 rounded-lg border border-border"
                      style={{ backgroundColor: brand.secondaryColor }}
                      title={`Secondary: ${brand.secondaryColor}`}
                    />
                  )}
                  {brand?.accentColor && (
                    <div
                      className="w-12 h-12 rounded-lg border border-border"
                      style={{ backgroundColor: brand.accentColor }}
                      title={`Accent: ${brand.accentColor}`}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── WEB & LINKS ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0 flex items-start gap-3">
            <Globe className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold">Web & Links</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Online presence and booking details.
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-5">
            <Field
              label="Website"
              value={brand?.website || brand?.websiteUrl || ""}
              onChange={update("website")}
              placeholder="https://yoursite.com"
              type="url"
            />
            <Field
              label="Booking link"
              value={brand?.bookingLink || ""}
              onChange={update("bookingLink")}
              placeholder="https://slotitnow.com/your-slug"
              type="url"
            />
            <Field
              label="Booking button text"
              value={brand?.bookingText || ""}
              onChange={update("bookingText")}
              placeholder="Book a meeting"
              hint="Text shown on the booking call-to-action"
            />
          </div>
        </div>
      </div>

      {/* ── SIGNATURE ── */}
      <div className="bg-card border border-border rounded-xl p-6 mt-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 sm:gap-8">
          <div className="sm:w-48 shrink-0 flex items-start gap-3">
            <LinkIcon className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <h3 className="text-lg font-semibold">Email Signature</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Name and title used in outgoing emails.
              </p>
            </div>
          </div>
          <div className="flex-1 space-y-5">
            <Field
              label="Signature name"
              value={brand?.signatureName || ""}
              onChange={update("signatureName")}
              placeholder="Your Name"
            />
            <Field
              label="Signature title"
              value={brand?.signatureTitle || ""}
              onChange={update("signatureTitle")}
              placeholder="CEO, Founder, etc."
            />
          </div>
        </div>
      </div>

      {/* ── STICKY SAVE BAR ── */}
      {hasUnsaved && (
        <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
          <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary" />
              <span className="text-sm text-muted-foreground">
                Unsaved changes to <span className="capitalize font-medium">{brandId}</span>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleRefresh}
                className="text-sm text-muted-foreground hover:text-foreground transition"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {saving ? "Saving…" : "Save brand"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
