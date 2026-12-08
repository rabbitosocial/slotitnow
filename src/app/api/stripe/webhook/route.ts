import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe-server";
import { adminDb } from "@/lib/firebase-admin";
import { STRIPE_PRODUCTS } from "@/lib/stripe";
import type Stripe from "stripe";

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

// Map price IDs back to plan names
const priceIdToPlan: Record<string, string> = {};
for (const [plan, product] of Object.entries(STRIPE_PRODUCTS)) {
  priceIdToPlan[product.priceId] = plan;
}

async function updateUserPlan(
  uid: string,
  plan: string,
  stripeCustomerId: string,
  stripeSubscriptionId: string
) {
  const userRef = adminDb.collection("users").doc(uid);
  await userRef.set(
    {
      plan,
      stripeCustomerId,
      stripeSubscriptionId,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  console.log(`[Stripe Webhook] Updated user ${uid} → plan: ${plan}`);
}

async function downgradeToFree(uid: string) {
  const userRef = adminDb.collection("users").doc(uid);
  await userRef.set(
    {
      plan: "free",
      stripeSubscriptionId: null,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  console.log(`[Stripe Webhook] Downgraded user ${uid} → free`);
}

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

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = session.metadata?.firebaseUid;
        const plan = session.metadata?.plan;

        if (!uid || !plan) {
          console.warn("[Stripe Webhook] checkout.session.completed missing metadata", {
            uid,
            plan,
          });
          break;
        }

        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id || "";
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id || "";

        await updateUserPlan(uid, plan, customerId, subscriptionId);
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const uid = subscription.metadata?.firebaseUid;
        if (!uid) break;

        // Determine plan from the subscription's price
        const priceId = subscription.items.data[0]?.price?.id;
        const plan = priceId ? priceIdToPlan[priceId] : undefined;

        if (plan && subscription.status === "active") {
          const customerId =
            typeof subscription.customer === "string"
              ? subscription.customer
              : subscription.customer?.id || "";
          await updateUserPlan(uid, plan, customerId, subscription.id);
        } else if (
          subscription.status === "canceled" ||
          subscription.status === "unpaid" ||
          subscription.status === "past_due"
        ) {
          await downgradeToFree(uid);
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const uid = subscription.metadata?.firebaseUid;
        if (uid) {
          await downgradeToFree(uid);
        }
        break;
      }

      default:
        // Unhandled event type — ignore
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[Stripe Webhook] Processing error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
