"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { listMeetings, type Meeting } from "@/lib/api/meetings";

export default function TestCrmPage() {
  const { profile } = useAuth();
  const [results, setResults] = useState<Record<string, { data: Meeting[]; error?: string }>>({});
  const [loading, setLoading] = useState(true);

  const brandIds = profile?.brands?.length
    ? profile.brands
    : profile?.brandId
      ? [profile.brandId]
      : [];

  useEffect(() => {
    if (brandIds.length === 0) {
      setLoading(false);
      return;
    }

    const from = new Date(2026, 10, 1); // Nov 1
    const to = new Date(2027, 0, 31); // Jan 31

    Promise.all(
      brandIds.map(async (brandId) => {
        try {
          const response = await listMeetings({
            brandId,
            from: from.toISOString(),
            to: to.toISOString(),
            limit: 5,
          });
          return { brandId, data: response.data ?? [], error: undefined };
        } catch (err) {
          return { brandId, data: [] as Meeting[], error: String(err) };
        }
      }),
    ).then((all) => {
      const r: Record<string, { data: Meeting[]; error?: string }> = {};
      for (const item of all) {
        r[item.brandId] = { data: item.data, error: item.error };
      }
      setResults(r);
      setLoading(false);
    });
  }, [brandIds.join(",")]);

  if (!profile) {
    return <div style={{ padding: "2rem", color: "#fff", background: "#111" }}>
      <h1>CRM Debug — Not logged in</h1>
      <p>Navigate to <a href="/login" style={{ color: "#4af" }}>/login</a> first, then come back.</p>
      <p>Profile: {JSON.stringify(profile)}</p>
    </div>;
  }

  return (
    <div style={{ padding: "2rem", color: "#fff", background: "#111", fontFamily: "monospace", fontSize: "13px" }}>
      <h1 style={{ fontSize: "18px", marginBottom: "12px" }}>CRM Debug — Meetings API</h1>
      <div style={{ marginBottom: "12px" }}>
        <strong>UID:</strong> {profile?.uid}<br/>
        <strong>Brands:</strong> {JSON.stringify(brandIds)}<br/>
        <strong>Profile.brands:</strong> {JSON.stringify(profile?.brands)}<br/>
        <strong>Profile.brandId:</strong> {profile?.brandId}<br/>
        <strong>Loading:</strong> {String(loading)}
      </div>

      {Object.entries(results).map(([brandId, { data, error }]) => (
        <div key={brandId} style={{ marginBottom: "16px", border: "1px solid #333", padding: "8px", borderRadius: "4px" }}>
          <h2 style={{ fontSize: "14px", color: error ? "#f88" : "#8f8" }}>
            Brand: {brandId} — {data.length} meetings {error && `(ERROR: ${error})`}
          </h2>
          {data.slice(0, 3).map((m, i) => (
            <pre key={i} style={{ marginLeft: "12px", color: "#ccc", whiteSpace: "pre-wrap", fontSize: "11px" }}>
              {JSON.stringify({
                meetingId: m.meetingId,
                title: m.title,
                startTime: m.startTime,
                startTimeType: typeof m.startTime,
                endTime: m.endTime,
                endTimeType: typeof m.endTime,
                status: m.status,
                calendarName: m.calendarName,
                calendarColor: m.calendarColor,
              }, null, 2)}
            </pre>
          ))}
          {data.length > 3 && <div style={{ color: "#888", marginLeft: "12px" }}>...and {data.length - 3} more</div>}

          {/* Test date parsing */}
          {data.length > 0 && (
            <div style={{ marginTop: "8px", padding: "4px 8px", background: "#1a1a2e", borderRadius: "4px" }}>
              <strong>Date parsing test (first meeting):</strong><br/>
              {(() => {
                const m = data[0];
                const rawStart = m.startTime;
                const rawEnd = m.endTime;
                const startDate = typeof rawStart === "string"
                  ? new Date(rawStart)
                  : rawStart && typeof rawStart === "object" && "_seconds" in (rawStart as Record<string, unknown>)
                    ? new Date((rawStart as unknown as { _seconds: number })._seconds * 1000)
                    : new Date(rawStart as string);
                const endDate = rawEnd
                  ? typeof rawEnd === "string"
                    ? new Date(rawEnd)
                    : rawEnd && typeof rawEnd === "object" && "_seconds" in (rawEnd as Record<string, unknown>)
                      ? new Date((rawEnd as unknown as { _seconds: number })._seconds * 1000)
                      : new Date(rawEnd as string)
                  : new Date(startDate.getTime() + 30 * 60000);
                return (
                  <span>
                    start: {startDate.toISOString()} (valid: {String(!isNaN(startDate.getTime()))})<br/>
                    end: {endDate.toISOString()} (valid: {String(!isNaN(endDate.getTime()))})
                  </span>
                );
              })()}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
