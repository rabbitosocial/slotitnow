import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe-server";
import type Stripe from "stripe";

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    if (WEBHOOK_SECRET && sig) {
      event = stripe.webhooks.constructEvent(body, sig, WEBHOOK_SECRET);
    } else {
      // No webhook secret configured — parse event directly (dev mode)
      console.warn("[Stripe Webhook] No STRIPE_WEBHOOK_SECRET — skipping signature verification");
      event = JSON.parse(body) as Stripe.Event;
    }
  } catch (err) {
    console.error("[Stripe Webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // User plan updates are handled by the central Stripe service in
  // rabbito-core. This endpoint only verifies the signature so Stripe
  // sees a 200 and doesn't retry.
  console.log(`[Stripe Webhook] Received ${event.type} — handled by central stripe service`);
  return NextResponse.json({ received: true });
}
