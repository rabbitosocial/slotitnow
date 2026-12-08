"use client";

import { useState, useEffect, useCallback, useRef, KeyboardEvent } from "react";
import { useBrand } from "@/lib/hooks/use-brand";
import {
  Loader2,
  RefreshCw,
  ExternalLink,
  MoreHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";

/* ═══════════════════════════════════════════════════════════
   Reusable field components
   ═══════════════════════════════════════════════════════════ */

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
  trailing,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  type?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div>
      {label && (
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-xs font-medium text-muted-foreground">
            {label}
          </label>
          {trailing}
        </div>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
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
  const isOver = maxLength ? value.length > maxLength : false;
  const overBy = maxLength ? value.length - maxLength : 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="block text-xs font-medium text-muted-foreground">
          {label}
        </label>
        {maxLength && (
          <span
            className={`text-xs ${
              isOver ? "text-red-500 font-medium" : "text-muted-foreground"
            }`}
          >
            {value.length} / {maxLength}
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className={`w-full bg-background border rounded-lg px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none ${
          isOver ? "border-red-500/50" : "border-border"
        }`}
      />
      {isOver && (
        <p className="text-xs text-red-500 mt-1">
          {overBy} characters over the limit. Trim it to save.
        </p>
      )}
      {hint && !isOver && (
        <p className="text-xs text-muted-foreground mt-1">{hint}</p>
      )}
    </div>
  );
}

/* ─── Tag/chip input ─── */

function TagInput({
  label,
  tags,
  onChange,
  placeholder,
  hint,
}: {
  label: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  hint?: string;
}) {
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function addTag(raw: string) {
    const tag = raw.trim();
    if (!tag) return;
    if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    onChange([...tags, tag]);
    setInput("");
  }

  function removeTag(idx: number) {
    onChange(tags.filter((_, i) => i !== idx));
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(input);
    } else if (e.key === "Backspace" && !input && tags.length > 0) {
      removeTag(tags.length - 1);
    }
  }

  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">
        {label}
      </label>
      <div
        className="flex flex-wrap items-center gap-1.5 bg-background border border-border rounded-lg px-3 py-2 min-h-[42px] cursor-text"
        onClick={() => inputRef.current?.focus()}
      >
        {tags.map((tag, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1 bg-muted text-foreground text-xs font-medium px-2.5 py-1 rounded-md"
          >
            {tag}
            <button
              onClick={(e) => {
                e.stopPropagation();
                removeTag(i);
              }}
              className="text-muted-foreground hover:text-foreground transition"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          onBlur={() => addTag(input)}
          placeholder={tags.length === 0 ? placeholder : "Add audience and press Enter"}
          className="flex-1 min-w-[140px] bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none py-0.5"
        />
      </div>
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

/* ─── Tone pill selector ─── */

const TONE_OPTIONS = [
  "Confident",
  "Friendly",
  "Plain spoken",
  "Playful",
  "Formal",
  "Bold",
];

function TonePills({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (tones: string[]) => void;
}) {
  function toggle(tone: string) {
    if (selected.includes(tone)) {
      onChange(selected.filter((t) => t !== tone));
    } else {
      onChange([...selected, tone]);
    }
  }

  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">
        Tone
      </label>
      <div className="flex flex-wrap gap-2">
        {TONE_OPTIONS.map((tone) => {
          const active = selected.includes(tone);
          return (
            <button
              key={tone}
              type="button"
              onClick={() => toggle(tone)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                active
                  ? "bg-primary/15 border-primary/40 text-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-foreground/20"
              }`}
            >
              {tone}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Brand color swatches ─── */

function BrandColorField({
  colors,
  value,
  onChange,
  hint,
}: {
  colors: string[];
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">
        Brand color
      </label>
      <div className="flex items-center gap-2">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={`w-8 h-8 rounded-full border-2 transition ${
              value.toLowerCase() === c.toLowerCase()
                ? "border-foreground ring-2 ring-accent"
                : "border-transparent hover:border-muted-foreground/40"
            }`}
            style={{ backgroundColor: c }}
            title={c}
          />
        ))}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#000000"
          className="w-24 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </div>
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   BrandEditor — main component
   ═══════════════════════════════════════════════════════════ */

interface BrandEditorProps {
  brandId: string;
  brandName?: string;
  brandLogo?: string;
  isDefault?: boolean;
}

export default function BrandEditor({
  brandId,
  brandName,
  brandLogo,
  isDefault,
}: BrandEditorProps) {
  const { brand, loading, saving, error, isNew, updateField, save, refresh } =
    useBrand(brandId);

  const [refreshing, setRefreshing] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>("");

  // Track unsaved changes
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

  /* ── Helpers for array-backed fields ── */

  /** Parse a field that may be a CSV string or JSON array into string[]. */
  const parseList = useCallback(
    (field: string): string[] => {
      const raw = brand?.[field];
      if (!raw) return [];
      if (Array.isArray(raw)) return raw as string[];
      if (typeof raw === "string") {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          // not JSON — treat as comma-separated
        }
        return raw
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);
      }
      return [];
    },
    [brand],
  );

  /** Store array fields as comma-separated string for backend compat. */
  function updateList(field: string, arr: string[]) {
    updateField(field, arr.join(", "));
  }

  /* ── Validation ── */
  const voiceLimit = 300;
  const voiceLen = (brand?.voice || "").length;
  const voiceOver = voiceLen > voiceLimit;
  const validationErrors: string[] = [];
  if (voiceOver) validationErrors.push("Voice is over the limit");

  /* ── Derived color swatches ── */
  const colorSwatches: string[] = [];
  if (brand?.primaryColor) colorSwatches.push(brand.primaryColor);
  if (brand?.secondaryColor) colorSwatches.push(brand.secondaryColor);
  if (brand?.accentColor) colorSwatches.push(brand.accentColor);
  // Fall back to some defaults if none set
  if (colorSwatches.length === 0) colorSwatches.push("#E24B3A", "#F5F5F0", "#4CAF7D", "#D9A04F");

  async function handleSave() {
    if (voiceOver) {
      toast.error("Trim the Voice field before saving.");
      return;
    }
    try {
      await save();
      setInitialSnapshot(JSON.stringify(brand));
      setHasUnsaved(false);
      toast.success(isNew ? "Brand created!" : "Brand saved!");
    } catch {
      toast.error("Failed to save brand");
    }
  }

  async function handleDiscard() {
    setRefreshing(true);
    try {
      await refresh();
      toast.success("Changes discarded");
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
          onClick={handleDiscard}
          className="bg-primary text-primary-foreground hover:opacity-90 px-4 py-2 rounded-lg text-sm font-medium transition"
        >
          Try again
        </button>
      </div>
    );
  }

  const displayLogo = brand?.logo || brandLogo;
  const displayName = (brand?.name as string) || brandName || brandId;

  return (
    <>
      {/* ── Brand header ── */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          {displayLogo ? (
            <Image
              src={displayLogo}
              alt=""
              width={48}
              height={48}
              className="w-12 h-12 rounded-xl object-contain border border-border bg-background"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary text-lg font-bold">
              {displayName[0]?.toUpperCase() || "?"}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold">{displayName}</h3>
              {isDefault && (
                <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded font-semibold">
                  Default
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              @{brandId} · slotitnow.com/{brandId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`/${brandId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 text-xs font-medium hover:bg-muted transition text-muted-foreground"
          >
            View booking page
          </a>
          <button className="p-2 border border-border rounded-lg hover:bg-muted transition text-muted-foreground">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── IDENTITY ── */}
      <div className="bg-card border border-border rounded-xl p-6 mb-5">
        <h4 className="text-base font-semibold mb-0.5">Identity</h4>
        <p className="text-xs text-muted-foreground mb-5">
          How this brand looks to guests.
        </p>

        <div className="flex flex-col sm:flex-row gap-6 mb-6">
          {/* Logo */}
          <div className="shrink-0">
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              Logo
            </label>
            {displayLogo ? (
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-20 h-20 rounded-xl border border-border bg-background flex items-center justify-center overflow-hidden">
                  <Image
                    src={displayLogo}
                    alt="Logo"
                    width={80}
                    height={80}
                    className="w-full h-full object-contain p-1"
                  />
                </div>
                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => {
                    const url = prompt("Enter new logo URL:", brand?.logo || "");
                    if (url !== null) updateField("logo", url);
                  }}
                >
                  Replace
                </button>
              </div>
            ) : (
              <div className="w-20 h-20 rounded-xl border border-dashed border-border bg-background flex items-center justify-center text-muted-foreground text-xs">
                No logo
              </div>
            )}
          </div>

          {/* Name + Slogan */}
          <div className="flex-1 space-y-4">
            <Field
              label="Display name"
              value={displayName}
              onChange={update("name")}
              placeholder="Your brand name"
              hint="Shown at the top of your booking page and signature."
            />
            <Field
              label="Slogan"
              value={brand?.slogan || ""}
              onChange={update("slogan")}
              placeholder="A short line under your name, like Premium architecture consulting"
              trailing={
                <span className="text-[10px] text-muted-foreground">
                  Optional
                </span>
              }
            />
          </div>
        </div>

        {/* Brand color */}
        <BrandColorField
          colors={colorSwatches}
          value={brand?.primaryColor || ""}
          onChange={update("primaryColor")}
          hint="Picked from your logo. Used for links in your signature."
        />
      </div>

      {/* ── MESSAGING ── */}
      <div className="bg-card border border-border rounded-xl p-6 mb-5">
        <h4 className="text-base font-semibold mb-0.5">Messaging</h4>
        <p className="text-xs text-muted-foreground mb-5">
          What this brand is for and who it speaks to. Used when SlotIt writes
          for you.
        </p>

        <div className="space-y-5">
          <TextareaField
            label="Objective"
            value={brand?.objective || ""}
            onChange={update("objective")}
            placeholder="What your brand is trying to achieve"
            rows={3}
            maxLength={500}
          />
          <TagInput
            label="Target audience"
            tags={parseList("target")}
            onChange={(tags) => updateList("target", tags)}
            placeholder="e.g. Decision makers"
          />
        </div>
      </div>

      {/* ── VOICE AND TONE ── */}
      <div className="bg-card border border-border rounded-xl p-6 mb-5">
        <h4 className="text-base font-semibold mb-0.5">Voice and tone</h4>
        <p className="text-xs text-muted-foreground mb-5">
          How this brand sounds.
        </p>

        <div className="space-y-5">
          <TonePills
            selected={parseList("tone")}
            onChange={(tones) => updateList("tone", tones)}
          />
          <TextareaField
            label="Voice"
            value={brand?.voice || ""}
            onChange={update("voice")}
            placeholder="Describe your brand's voice and personality..."
            rows={3}
            maxLength={voiceLimit}
          />
        </div>
      </div>

      {/* ── STICKY SAVE BAR ── */}
      {hasUnsaved && (
        <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
          <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary" />
                <span className="text-sm text-muted-foreground">
                  Unsaved changes
                </span>
              </div>
              {validationErrors.length > 0 && (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-sm text-red-500">
                    {validationErrors.join(", ")}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleDiscard}
                disabled={refreshing}
                className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving || voiceOver}
                className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
