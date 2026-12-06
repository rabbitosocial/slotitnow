"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firestore";
import { Loader2, Clock } from "lucide-react";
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
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["availability", profile?.uid],
    enabled: !!profile?.uid,
    queryFn: async () => {
      const snap = await getDocs(
        collection(db, "users", profile!.uid, "availability")
      );
      const items = snap.docs.map((d) => d.data() as AvailabilityRule);
      return items.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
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
      if (!profile) return;
      await updateDoc(
        doc(db, "users", profile.uid, "availability", ruleId),
        { [field]: value }
      );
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

      <div className="mt-6 bg-card border border-border rounded-xl p-5 flex items-start gap-3">
        <Clock className="w-5 h-5 text-accent mt-0.5" />
        <div>
          <p className="text-sm font-medium">Timezone</p>
          <p className="text-sm text-muted-foreground">
            {profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Change your timezone in{" "}
            <a href="/dashboard/settings" className="text-accent hover:underline">
              Settings
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
