import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/**
 * GET /api/calendar/meetings?from=ISO&to=ISO
 *
 * Fetches meetings directly from Firestore (crm/{brandId}/meetings) for all
 * brands the authenticated user has access to. This bypasses the CRM REST API
 * and its per-brand auth layer, since we verify the Firebase ID token and check
 * the user's brands list ourselves.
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
    } catch {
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
      return NextResponse.json({ data: [], brands: [] });
    }

    // 3. Parse date range from query params
    const fromParam = req.nextUrl.searchParams.get("from");
    const toParam = req.nextUrl.searchParams.get("to");
    const limitParam = req.nextUrl.searchParams.get("limit");

    const now = new Date();
    const from = fromParam ? new Date(fromParam) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const to = toParam ? new Date(toParam) : new Date(now.getFullYear(), now.getMonth() + 2, 0);
    const limit = limitParam ? Math.min(parseInt(limitParam, 10), 500) : 300;

    // 4. Query meetings from each brand's CRM collection
    const { Timestamp } = await import("firebase-admin/firestore");
    const fromTs = Timestamp.fromDate(from);
    const toTs = Timestamp.fromDate(to);

    const brandResults = await Promise.all(
      brands.map(async (brandId) => {
        try {
          const meetingsRef = adminDb.collection(`crm/${brandId}/meetings`);
          const snap = await meetingsRef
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
            };
          });
        } catch (err) {
          console.error(`[calendar/meetings] Error fetching brand ${brandId}:`, err);
          return [];
        }
      }),
    );

    const allMeetings = brandResults.flat();

    return NextResponse.json({
      data: allMeetings,
      brands,
      meta: {
        from: from.toISOString(),
        to: to.toISOString(),
        total: allMeetings.length,
      },
    });
  } catch (error) {
    console.error("[calendar/meetings] Unhandled error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Internal server error" } },
      { status: 500 },
    );
  }
}
