import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getProfile, updateProfile } from "@/lib/meetings-api";

/**
 * Brand → Gmail mapping API.
 * Now accessed via meetings service GET/PUT /profile.
 *
 * GET  /api/gmail/mappings → returns all mappings
 * PUT  /api/gmail/mappings → saves/deletes a mapping for a single brand
 */

function getBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  return authHeader.slice(7);
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const token = getBearerToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const profile = await getProfile(token);
    const mappings = profile.gmailMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message?.includes("401")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Gmail mappings GET error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  await connection();
  try {
    const token = getBearerToken(req);
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      brandId?: string;
      integrationBrandId?: string;
      accountKey?: string;
      clear?: boolean;
    };

    if (!body.brandId) {
      return NextResponse.json({ error: "Missing brandId" }, { status: 400 });
    }

    if (body.clear) {
      // Remove the mapping — read current, delete key, write back
      const profile = await getProfile(token);
      const existing = { ...(profile.gmailMappings || {}) };
      delete existing[body.brandId];
      await updateProfile(token, { gmailMappings: existing });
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
      await updateProfile(token, {
        gmailMappings: {
          [body.brandId]: mapping,
        },
      });
    }

    // Return updated mappings
    const updated = await getProfile(token);
    const mappings = updated.gmailMappings || {};
    return NextResponse.json({ mappings });
  } catch (err) {
    if ((err as Error).message?.includes("401")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Gmail mappings PUT error:", err);
    const msg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
