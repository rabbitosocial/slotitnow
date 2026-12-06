import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

const CRM_BASE = "https://us-central1-rabbito.cloudfunctions.net/crm-v2";

/**
 * GET /api/calendar/meetings?from=ISO&to=ISO
 *
 * Server-side route that:
 * 1. Verifies the Firebase ID token
 * 2. Reads the user's brands from their profile
 * 3. Calls the CRM API for each brand's meetings (using the same token)
 * 4. Falls back to direct Firestore queries if the CRM API fails
 */
export async function GET(req: NextRequest) {
  try {
    // 1. Verify Firebase Auth token
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Missing authorization" } },
        { status: 401 },
      );
    }

    const token = authHeader.slice(7);
    let uid: string;
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      uid = decoded.uid;
    } catch (err) {
      console.error("[calendar/meetings] Token verification failed:", err);
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Invalid token" } },
        { status: 401 },
      );
    }

    // 2. Get user profile to find their brands
    const userSnap = await adminDb.collection("users").doc(uid).get();
    if (!userSnap.exists) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "User profile not found" } },
        { status: 404 },
      );
    }

    const userData = userSnap.data()!;
    const brands: string[] = userData.brands?.length
      ? userData.brands
      : userData.brandId
        ? [userData.brandId]
        : [];

    if (brands.length === 0) {
      return NextResponse.json({ data: [], brands: [], debug: { uid, reason: "no brands" } });
    }

    // 3. Parse date range
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const limitParam = req.nextUrl.searchParams.get("limit");

    const now = new Date();
    const from = fromParam || new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const to = toParam || new Date(now.getFullYear(), now.getMonth() + 2, 0).toISOString();
    const limit = limitParam || "300";

    // 4. Try CRM API first for each brand, fall back to direct Firestore
    const debug: Record<string, unknown> = { uid, brands, method: "crm-api" };
    const brandErrors: Record<string, string> = {};
    let usedFallback = false;

    const brandResults = await Promise.all(
      brands.map(async (brandId) => {
        try {
          // Call CRM API directly (server-to-server)
          const url = `${CRM_BASE}/v1/meetings?brandId=${encodeURIComponent(brandId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=${limit}`;
          const res = await fetch(url, {
            headers: {
              "Authorization": `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          });

          if (!res.ok) {
            const errBody = await res.text();
            brandErrors[brandId] = `CRM ${res.status}: ${errBody.substring(0, 200)}`;
            console.error(`[calendar/meetings] CRM API error for ${brandId}:`, res.status, errBody.substring(0, 200));
            // Fall back to direct Firestore for this brand
            return await fetchMeetingsFromFirestore(brandId, from, to, parseInt(limit, 10));
          }

          const body = await res.json();
          return (body.data || []).map((m: Record<string, unknown>) => ({
            ...m,
            brandId,
          }));
        } catch (err) {
          brandErrors[brandId] = `fetch error: ${err instanceof Error ? err.message : String(err)}`;
          console.error(`[calendar/meetings] Exception for ${brandId}:`, err);
          // Fall back to direct Firestore
          return await fetchMeetingsFromFirestore(brandId, from, to, parseInt(limit, 10));
        }
      }),
    );

    if (Object.keys(brandErrors).length > 0) {
      debug.method = "hybrid";
      debug.brandErrors = brandErrors;
      usedFallback = true;
    }

    const allMeetings = brandResults.flat();
    debug.total = allMeetings.length;
    debug.usedFallback = usedFallback;

    return NextResponse.json({
      data: allMeetings,
      brands,
      debug,
    });
  } catch (error) {
    console.error("[calendar/meetings] Unhandled error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Internal server error" }, debug: { error: String(error) } },
      { status: 500 },
    );
  }
}

/**
 * Direct Firestore fallback: query crm/{brandId}/meetings when CRM API fails.
 */
async function fetchMeetingsFromFirestore(
  brandId: string,
  from: string,
  to: string,
  limit: number,
): Promise<Record<string, unknown>[]> {
  try {
    const { Timestamp } = await import("firebase-admin/firestore");
    const fromTs = Timestamp.fromDate(new Date(from));
    const toTs = Timestamp.fromDate(new Date(to));

    const snap = await adminDb
      .collection(`crm/${brandId}/meetings`)
      .where("startTime", ">=", fromTs)
      .where("startTime", "<=", toTs)
      .orderBy("startTime", "asc")
      .limit(limit)
      .get();

    return snap.docs.map((doc) => {
      const d = doc.data();
      return {
        meetingId: doc.id,
        brandId,
        source: d.source || "google",
        externalId: d.externalId || null,
        status: d.status || "scheduled",
        title: d.title || "",
        startTime: d.startTime?.toDate?.()?.toISOString() || null,
        endTime: d.endTime?.toDate?.()?.toISOString() || null,
        timezone: d.timezone || null,
        location: d.location || null,
        meetLink: d.meetLink || null,
        guestName: d.guestName || null,
        guestEmail: d.guestEmail || null,
        contactId: d.contactId || null,
        hostName: d.hostName || null,
        hostEmail: d.hostEmail || null,
        accountKey: d.accountKey || null,
        accountEmail: d.accountEmail || null,
        calendarId: d.calendarId || null,
        calendarName: d.calendarName || null,
        calendarColor: d.calendarColor || null,
        created_at: d.created_at?.toDate?.()?.toISOString() || null,
        updated_at: d.updated_at?.toDate?.()?.toISOString() || null,
        _source: "firestore-fallback",
      };
    });
  } catch (err) {
    console.error(`[calendar/meetings] Firestore fallback failed for ${brandId}:`, err);
    return [];
  }
}
