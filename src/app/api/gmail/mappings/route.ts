import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/**
 * Brand → Gmail mapping API.
 *
 * Stored in Firestore: users/{uid}.gmailMappings
 *
 * Shape:
 *   {
 *     [brandId: string]: {
 *       integrationBrandId: string; // brand that owns the Gmail integration
 *       accountKey?: string;        // specific Gmail account key (future multi-account)
 *     }
 *   }
 *
 * GET  /api/gmail/mappings → returns all mappings
 * PUT  /api/gmail/mappings → saves/deletes a mapping for a single brand
 *      body: { brandId, integrationBrandId, accountKey? }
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
    const mappings = userDoc.data()?.gmailMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Gmail mappings GET error:", err);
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
      clear?: boolean;
    };

    if (!body.brandId) {
      return NextResponse.json({ error: "Missing brandId" }, { status: 400 });
    }

    const userRef = adminDb.collection("users").doc(uid);

    if (body.clear) {
      // Remove the mapping for this brand — read-modify-write
      const snap = await userRef.get();
      const existing = snap.data()?.gmailMappings || {};
      delete existing[body.brandId];
      await userRef.set({ gmailMappings: existing }, { merge: true });
    } else {
      if (!body.integrationBrandId) {
        return NextResponse.json(
          { error: "Missing integrationBrandId" },
          { status: 400 },
        );
      }
      const mapping: Record<string, string> = {
        integrationBrandId: body.integrationBrandId,
      };
      if (body.accountKey) {
        mapping.accountKey = body.accountKey;
      }
      await userRef.set(
        {
          gmailMappings: {
            [body.brandId]: mapping,
          },
        },
        { merge: true },
      );
    }

    // Return updated mappings
    const userDoc = await userRef.get();
    const mappings = userDoc.data()?.gmailMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Gmail mappings PUT error:", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
