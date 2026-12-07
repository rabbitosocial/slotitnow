import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/**
 * Brand → Calendar mapping API.
 *
 * Stored in Firestore: users/{uid}.calendarMappings
 *
 * Shape:
 *   {
 *     [brandId: string]: {
 *       integrationBrandId: string; // brand that owns the Google Calendar integration
 *       accountKey: string;         // Google account key
 *       calendarId: string;         // specific calendar ID
 *     }
 *   }
 *
 * GET  /api/calendar/mappings → returns all mappings
 * PUT  /api/calendar/mappings → saves/deletes a mapping for a single brand
 *      body: { brandId, integrationBrandId, accountKey, calendarId }
 *      To remove a mapping, send { brandId, clear: true }
 */

async function verifyAuth(req: NextRequest): Promise<string> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Unauthorized");
  }
  const token = authHeader.slice(7);
  const decoded = await adminAuth.verifyIdToken(token);
  return decoded.uid;
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const uid = await verifyAuth(req);
    const userDoc = await adminDb.collection("users").doc(uid).get();
    const mappings = userDoc.data()?.calendarMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Calendar mappings GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  await connection();
  try {
    const uid = await verifyAuth(req);
    const body = (await req.json()) as {
      brandId?: string;
      integrationBrandId?: string;
      accountKey?: string;
      calendarId?: string;
      clear?: boolean;
    };

    if (!body.brandId) {
      return NextResponse.json({ error: "Missing brandId" }, { status: 400 });
    }

    const userRef = adminDb.collection("users").doc(uid);

    if (body.clear) {
      // Remove the mapping for this brand — read-modify-write
      const snap = await userRef.get();
      const existing = snap.data()?.calendarMappings || {};
      delete existing[body.brandId];
      await userRef.set({ calendarMappings: existing }, { merge: true });
    } else {
      if (!body.integrationBrandId || !body.accountKey || !body.calendarId) {
        return NextResponse.json(
          { error: "Missing integrationBrandId, accountKey, or calendarId" },
          { status: 400 },
        );
      }
      await userRef.set(
        {
          calendarMappings: {
            [body.brandId]: {
              integrationBrandId: body.integrationBrandId,
              accountKey: body.accountKey,
              calendarId: body.calendarId,
            },
          },
        },
        { merge: true },
      );
    }

    // Return updated mappings
    const userDoc = await userRef.get();
    const mappings = userDoc.data()?.calendarMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Calendar mappings PUT error:", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
