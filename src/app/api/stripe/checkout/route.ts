import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe-server";
import { STRIPE_PRODUCTS } from "@/lib/stripe";
import { getProfile } from "@/lib/meetings-api";

export async function POST(req: NextRequest) {
  try {
    const auth = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!auth) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    // Verify via meetings service — returns profile with uid + email
    let uid: string;
    let email: string;
    try {
      const profile = await getProfile(auth);
      uid = profile.uid;
      email = profile.email || "";
    } catch {
      return NextResponse.json({ message: "Invalid token" }, { status: 401 });
    }

    const { plan } = await req.json() as { plan: string };

    if (plan !== "pro" && plan !== "team") {
      return NextResponse.json(
        { message: "Invalid plan. Must be 'pro' or 'team'." },
        { status: 400 }
      );
    }

    const product = STRIPE_PRODUCTS[plan as "pro" | "team"];
    const origin = req.headers.get("origin") || "https://slotitnow.com";

    const stripe = getStripe();

    // Create or retrieve Stripe customer
    const existingCustomers = await stripe.customers.list({
      email,
      limit: 1,
    });

    let customerId: string;
    if (existingCustomers.data.length > 0) {
      customerId = existingCustomers.data[0].id;
    } else {
      const customer = await stripe.customers.create({
        email,
        metadata: { firebaseUid: uid, app: "slotitnow" },
      });
      customerId = customer.id;
    }

    // Create Stripe Checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [
        {
          price: product.priceId,
          quantity: 1,
        },
      ],
      metadata: {
        firebaseUid: uid,
        plan,
        app: "slotitnow",
      },
      subscription_data: {
        metadata: {
          firebaseUid: uid,
          plan,
          app: "slotitnow",
        },
      },
      success_url: `${origin}/overview?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/signup?plan=${plan}&checkout=cancelled`,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    return NextResponse.json(
      { message: "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
