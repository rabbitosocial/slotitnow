"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { nanoid } from "nanoid";
import {
  Plus,
  Pencil,
  Trash2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import type { EventType } from "@/lib/types";

const COLORS = [
  "#E39C43", "#ABABED", "#4CAF50", "#2196F3", "#F44336",
  "#FF9800", "#9C27B0", "#00BCD4", "#795548", "#607D8B",
];

const DURATIONS = [15, 30, 45, 60, 90, 120];

export default function EventTypesPage() {
  const { profile, getToken } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(30);
  const [bufferAfter, setBufferAfter] = useState(15);
  const [color, setColor] = useState(COLORS[0]);
  const [location, setLocation] = useState<EventType["location"]>("google_meet");

  const { data: eventTypes = [], isLoading } = useQuery({
    queryKey: ["eventTypes", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const token = getToken();
      const res = await fetch("/api/meetings/event-types", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch event types");
      const data = await res.json();
      return data.eventTypes as EventType[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = getToken();
      const id = editingId || nanoid(10);
      const eventSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const method = editingId ? "PUT" : "POST";
      const res = await fetch("/api/meetings/event-types", {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id,
          name,
          slug: eventSlug,
          description,
          duration,
          bufferBefore: 0,
          bufferAfter,
          color,
          location,
          active: true,
        }),
      });
      if (!res.ok) throw new Error("Failed to save event type");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eventTypes"] });
      resetForm();
      toast.success(editingId ? "Meeting type updated" : "Meeting type created");
    },
    onError: () => toast.error("Failed to save meeting type"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = getToken();
      const res = await fetch(`/api/meetings/event-types?id=${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to delete event type");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eventTypes"] });
      toast.success("Meeting type deleted");
    },
  });

  function resetForm() {
    setShowForm(false);
    setEditingId(null);
    setName("");
    setSlug("");
    setDescription("");
    setDuration(30);
    setBufferAfter(15);
    setColor(COLORS[0]);
    setLocation("google_meet");
  }

  function startEdit(et: EventType) {
    setEditingId(et.id);
    setName(et.name);
    setSlug(et.slug);
    setDescription(et.description || "");
    setDuration(et.duration);
    setBufferAfter(et.bufferAfter);
    setColor(et.color);
    setLocation(et.location);
    setShowForm(true);
  }

  function copyLink(eventSlug: string) {
    const bookingSlug = profile?.brandId || profile?.username;
    navigator.clipboard.writeText(
      `https://slotitnow.com/${bookingSlug}/${eventSlug}`
    );
    toast.success("Booking link copied!");
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-bold">Meeting Types</h2>
          <p className="text-muted-foreground mt-1">
            Create meeting types for people to book
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-primary text-primary-foreground hover:opacity-90 px-4 py-2.5 rounded-lg font-medium transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Meeting Type
          </button>
        )}
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <div className="bg-card border border-border rounded-xl p-6 mb-8">
          <h3 className="text-lg font-semibold mb-4">
            {editingId ? "Edit Meeting Type" : "New Meeting Type"}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingId) {
                    setSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-")
                    );
                  }
                }}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="e.g. 30 Minute Meeting"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">
                URL Slug
              </label>
              <div className="flex items-center bg-background border border-border rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-accent">
                <span className="text-muted-foreground text-sm pl-3 select-none">
                  /{profile?.brandId || profile?.username}/
                </span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) =>
                    setSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                    )
                  }
                  className="flex-1 bg-transparent py-2.5 pr-4 text-foreground focus:outline-none"
                  placeholder="30-minute-meeting"
                />
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium mb-1.5">
                Description{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                placeholder="A quick meeting to discuss..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">
                Duration
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} minutes
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">
                Buffer After
              </label>
              <select
                value={bufferAfter}
                onChange={(e) => setBufferAfter(Number(e.target.value))}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value={0}>No buffer</option>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">
                Location
              </label>
              <select
                value={location}
                onChange={(e) =>
                  setLocation(e.target.value as EventType["location"])
                }
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              >
                <option value="google_meet">Google Meet</option>
                <option value="phone">Phone Call</option>
                <option value="in_person">In Person</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Color</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-full border-2 transition ${
                      color === c ? "border-foreground scale-110" : "border-transparent"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="flex gap-3 mt-6">
            <button
              onClick={() => saveMutation.mutate()}
              disabled={!name || saveMutation.isPending}
              className="bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 px-5 py-2.5 rounded-lg font-medium transition flex items-center gap-2"
            >
              {saveMutation.isPending && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {editingId ? "Update" : "Create"}
            </button>
            <button
              onClick={resetForm}
              className="text-muted-foreground hover:text-foreground px-5 py-2.5 rounded-lg transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Event Types List */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : eventTypes.length === 0 ? (
        <div className="text-center py-16 bg-card border border-border rounded-xl">
          <Clock className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-1">No meeting types yet</h3>
          <p className="text-muted-foreground text-sm mb-4">
            Create your first meeting type to start accepting bookings
          </p>
          <button
            onClick={() => setShowForm(true)}
            className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2.5 rounded-lg font-medium transition"
          >
            Create Meeting Type
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {eventTypes.map((et) => (
            <div
              key={et.id}
              className="bg-card border border-border rounded-xl p-5 flex items-start gap-4"
            >
              <div
                className="w-3 h-full min-h-[60px] rounded-full flex-shrink-0"
                style={{ backgroundColor: et.color }}
              />
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold">{et.name}</h4>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {et.duration} min
                  {et.bufferAfter > 0 && ` · ${et.bufferAfter}min buffer`}
                </p>
                {et.description && (
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    {et.description}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-3">
                  <button
                    onClick={() => copyLink(et.slug)}
                    className="text-xs text-accent hover:underline flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy link
                  </button>
                  <a
                    href={`/${profile?.brandId || profile?.username}/${et.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> Preview
                  </a>
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => startEdit(et)}
                  className="p-2 hover:bg-accent/10 rounded-lg transition"
                >
                  <Pencil className="w-4 h-4 text-muted-foreground" />
                </button>
                <button
                  onClick={() => {
                    if (confirm("Delete this meeting type?")) {
                      deleteMutation.mutate(et.id);
                    }
                  }}
                  className="p-2 hover:bg-destructive/10 rounded-lg transition"
                >
                  <Trash2 className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
