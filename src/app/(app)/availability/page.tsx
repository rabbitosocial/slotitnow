"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { AvailabilityRule } from "@/lib/types";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (let m = 0; m < 60; m += 30) {
    TIME_OPTIONS.push(
      `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`
    );
  }
}

function formatTime12(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function AvailabilityPage() {
  const { profile, getToken } = useAuth();
  const queryClient = useQueryClient();

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["availability", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const token = getToken();
      const res = await fetch("/api/meetings/availability", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch availability");
      const data = await res.json();
      return (data.availability as AvailabilityRule[]).sort(
        (a, b) => a.dayOfWeek - b.dayOfWeek
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      ruleId,
      field,
      value,
    }: {
      ruleId: string;
      field: string;
      value: string | boolean;
    }) => {
      const token = getToken();
      const res = await fetch("/api/meetings/availability", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: ruleId, [field]: value }),
      });
      if (!res.ok) throw new Error("Failed to update availability");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast.success("Availability updated");
    },
    onError: () => toast.error("Failed to update"),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h2 className="text-3xl font-bold">Availability</h2>
        <p className="text-muted-foreground mt-1">
          Set the hours you&apos;re available for bookings
        </p>
      </div>

      <div className="bg-card border border-border rounded-xl divide-y divide-border">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="flex items-center gap-4 px-6 py-4"
          >
            {/* Toggle */}
            <button
              onClick={() =>
                updateMutation.mutate({
                  ruleId: rule.id,
                  field: "enabled",
                  value: !rule.enabled,
                })
              }
              className={`w-10 h-6 rounded-full relative transition ${
                rule.enabled ? "bg-primary" : "bg-muted"
              }`}
            >
              <span
                className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${
                  rule.enabled ? "translate-x-4.5" : "translate-x-0.5"
                }`}
              />
            </button>

            {/* Day Name */}
            <span
              className={`w-28 font-medium text-sm ${
                rule.enabled ? "text-foreground" : "text-muted-foreground"
              }`}
            >
              {DAY_NAMES[rule.dayOfWeek]}
            </span>

            {rule.enabled ? (
              <div className="flex items-center gap-2">
                <select
                  value={rule.startTime}
                  onChange={(e) =>
                    updateMutation.mutate({
                      ruleId: rule.id,
                      field: "startTime",
                      value: e.target.value,
                    })
                  }
                  className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {formatTime12(t)}
                    </option>
                  ))}
                </select>
                <span className="text-muted-foreground text-sm">to</span>
                <select
                  value={rule.endTime}
                  onChange={(e) =>
                    updateMutation.mutate({
                      ruleId: rule.id,
                      field: "endTime",
                      value: e.target.value,
                    })
                  }
                  className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {formatTime12(t)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">Unavailable</span>
            )}
          </div>
        ))}
      </div>

    </div>
  );
}
