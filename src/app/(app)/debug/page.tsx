"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase";
import { listMeetings, type Meeting } from "@/lib/api/meetings";

/**
 * DEBUG PAGE — DELETE once calendar is confirmed working.
 * Tests the entire CRM API pipeline with real auth.
 */
export default function DebugPage() {
  const { profile, user } = useAuth();
  const [results, setResults] = useState<string>("Click a test to run it");
  const [loading, setLoading] = useState(false);

  async function runTest(name: string, fn: () => Promise<unknown>) {
    setLoading(true);
    setResults((prev) => prev + `\n\n--- ${name} ---\n`);
    try {
      const result = await fn();
      setResults((prev) => prev + JSON.stringify(result, null, 2));
    } catch (err) {
      setResults(
        (prev) =>
          prev +
          `ERROR: ${err instanceof Error ? err.message : String(err)}\n${err instanceof Error ? err.stack : ""}`
      );
    } finally {
      setLoading(false);
    }
  }

  // Test 1: Check auth state
  async function testAuth() {
    return {
      hasUser: !!user,
      uid: user?.uid,
      email: user?.email,
      hasCurrentUser: !!auth.currentUser,
      currentUserUid: auth.currentUser?.uid,
      tokenLength: auth.currentUser
        ? (await auth.currentUser.getIdToken()).length
        : "N/A",
      profile: profile
        ? {
            uid: profile.uid,
            brandId: profile.brandId,
            brands: profile.brands,
            plan: profile.plan,
          }
        : null,
    };
  }

  // Test 2: Raw fetch to proxy with token
  async function testRawProxy() {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { error: "No auth token" };

    const url = `/api/crm/v1/meetings?brandId=media&from=2026-12-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z&limit=5`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text.substring(0, 500);
    }

    return {
      status: res.status,
      statusText: res.statusText,
      contentType: res.headers.get("content-type"),
      bodyLength: text.length,
      parsed:
        typeof parsed === "object" && parsed !== null
          ? {
              hasData: "data" in parsed,
              dataIsArray: Array.isArray((parsed as Record<string, unknown>).data),
              dataLength: Array.isArray((parsed as Record<string, unknown>).data)
                ? (parsed as { data: unknown[] }).data.length
                : "N/A",
              first: Array.isArray((parsed as Record<string, unknown>).data)
                ? (() => {
                    const m = (parsed as { data: Meeting[] }).data[0];
                    if (!m) return "empty";
                    return {
                      meetingId: m.meetingId,
                      title: m.title?.substring(0, 30),
                      startTime: m.startTime,
                      startTimeType: typeof m.startTime,
                      status: m.status,
                    };
                  })()
                : "not array",
              keys: Object.keys(parsed as object),
            }
          : { raw: String(parsed).substring(0, 300) },
    };
  }

  // Test 3: Use listMeetings() helper
  async function testListMeetings() {
    const response = await listMeetings({
      brandId: "media",
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-31T23:59:59.999Z",
      limit: 5,
    });
    return {
      hasData: !!response.data,
      dataIsArray: Array.isArray(response.data),
      dataLength: response.data?.length ?? "N/A",
      pagination: response.pagination,
      firstMeeting: response.data?.[0]
        ? {
            meetingId: response.data[0].meetingId,
            title: response.data[0].title?.substring(0, 30),
            startTime: response.data[0].startTime,
            startTimeType: typeof response.data[0].startTime,
            endTime: response.data[0].endTime,
            status: response.data[0].status,
          }
        : "none",
    };
  }

  // Test 4: Full calendar data flow
  async function testCalendarFlow() {
    const brands = profile?.brands?.length
      ? profile.brands
      : profile?.brandId
        ? [profile.brandId]
        : [];

    const date = new Date();
    const from = new Date(date.getFullYear(), date.getMonth() - 1, 1);
    const to = new Date(date.getFullYear(), date.getMonth() + 2, 0);

    const brandResults: { brand: string; count: number; error?: string }[] = [];

    const results = await Promise.all(
      brands.map(async (brandId) => {
        try {
          const response = await listMeetings({
            brandId,
            from: from.toISOString(),
            to: to.toISOString(),
            limit: 200,
          });
          brandResults.push({
            brand: brandId,
            count: response.data?.length ?? 0,
          });
          return response;
        } catch (err) {
          brandResults.push({
            brand: brandId,
            count: 0,
            error: err instanceof Error ? err.message : String(err),
          });
          return { data: [] as Meeting[] };
        }
      })
    );

    const allMeetings = results.flatMap((r) => r.data ?? []);

    // Test date parsing
    let validDates = 0;
    let invalidDates = 0;
    for (const m of allMeetings.slice(0, 20)) {
      const d = new Date(m.startTime);
      if (isNaN(d.getTime())) invalidDates++;
      else validDates++;
    }

    return {
      brands: brandResults,
      totalMeetings: allMeetings.length,
      dateRange: { from: from.toISOString(), to: to.toISOString() },
      dateParsingTest: {
        tested: Math.min(20, allMeetings.length),
        valid: validDates,
        invalid: invalidDates,
      },
      sampleMeeting: allMeetings[0]
        ? {
            meetingId: allMeetings[0].meetingId,
            title: allMeetings[0].title?.substring(0, 30),
            startTime: allMeetings[0].startTime,
            startTimeType: typeof allMeetings[0].startTime,
            parsedDate: new Date(allMeetings[0].startTime).toISOString(),
          }
        : "none",
    };
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4 text-yellow-400">
        🔧 Calendar Debug Page
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        DELETE this page once calendar is working. Navigate to /debug
      </p>

      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={() => runTest("Auth State", testAuth)}
          disabled={loading}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          1. Test Auth
        </button>
        <button
          onClick={() => runTest("Raw Proxy", testRawProxy)}
          disabled={loading}
          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
        >
          2. Test Raw Proxy
        </button>
        <button
          onClick={() => runTest("listMeetings()", testListMeetings)}
          disabled={loading}
          className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
        >
          3. Test listMeetings()
        </button>
        <button
          onClick={() => runTest("Full Calendar Flow", testCalendarFlow)}
          disabled={loading}
          className="px-4 py-2 bg-orange-600 text-white rounded hover:bg-orange-700 disabled:opacity-50"
        >
          4. Test Full Flow
        </button>
        <button
          onClick={() => setResults("Click a test to run it")}
          className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
        >
          Clear
        </button>
      </div>

      <pre className="bg-black/50 border border-border rounded-lg p-4 text-xs text-green-400 whitespace-pre-wrap overflow-auto max-h-[70vh]">
        {results}
      </pre>
    </div>
  );
}
