import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { adminAuth } from "@/lib/firebase-admin";
import { adminDb } from "@/lib/firebase-admin";
import { crmFetch, findConnectedGmail } from "@/lib/crm-server";

interface SetSignatureResult {
  sendAsEmail: string;
  isDefault: boolean;
}

/**
 * POST /api/meetings/signature/upload-gmail
 *
 * Uploads the given signature HTML to the user's Gmail account.
 * Uses CRM v2 OIDC auth (server-to-server) to call the set-signature endpoint.
 *
 * Body: { signatureHtml: string, brandId: string }
 */
export async function POST(req: NextRequest) {
  await connection();
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.slice(7);
    const decoded = await adminAuth.verifyIdToken(token);
    const uid = decoded.uid;

    const body = await req.json();
    const { signatureHtml, brandId } = body as {
      signatureHtml?: string;
      brandId?: string;
    };

    if (!signatureHtml) {
      return NextResponse.json({ error: "signatureHtml required" }, { status: 400 });
    }
    if (!brandId) {
      return NextResponse.json({ error: "brandId required" }, { status: 400 });
    }

    // Find connected Gmail — check gmailMappings first, then search brands
    let gmailBrandId: string | undefined;
    let gmailEmail: string | undefined;

    const userDoc = await adminDb.collection("users").doc(uid).get();
    const userData = userDoc.data();
    const gmailMappings = userData?.gmailMappings as
      | Record<string, { integrationBrandId: string }>
      | undefined;

    if (gmailMappings?.[brandId]?.integrationBrandId) {
      gmailBrandId = gmailMappings[brandId].integrationBrandId;
    }

    if (!gmailBrandId) {
      // Search for connected Gmail across all brands
      const found = await findConnectedGmail(uid, brandId);
      if (found) {
        gmailBrandId = found.brandId;
        gmailEmail = found.status.email;
      }
    }

    if (!gmailBrandId) {
      return NextResponse.json(
        {
          error: "Gmail not connected",
          detail: "Connect Gmail from Settings → Integrations first.",
        },
        { status: 400 },
      );
    }

    // If we didn't get email from findConnectedGmail, look it up
    if (!gmailEmail) {
      const integSnap = await adminDb
        .collection("crm")
        .doc(gmailBrandId)
        .collection("integrations")
        .doc("gmail")
        .get();
      gmailEmail = integSnap.data()?.email;
    }

    if (!gmailEmail) {
      return NextResponse.json(
        {
          error: "Gmail email not found",
          detail: "Reconnect Gmail from Settings.",
        },
        { status: 400 },
      );
    }

    // Call CRM v2 set-signature endpoint via OIDC auth
    const result = await crmFetch<SetSignatureResult>(
      uid,
      `/v1/integrations/gmail/set-signature`,
      {
        method: "POST",
        body: {
          brandId: gmailBrandId,
          signatureHtml,
          sendAsEmail: gmailEmail,
        },
      },
    );

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("Gmail signature upload error:", err);
    const message = (err as Error).message || "Failed to upload signature";
    const status = message.includes("permission not granted") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
