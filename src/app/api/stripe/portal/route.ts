import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe-server";
import { getProfile } from "@/lib/meetings-api";

export async function POST(req: NextRequest) {
  try {
    const auth = req.headers.get("authorization")?.replace("Bearer ", "");
    if (!auth) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    let stripeCustomerId: string | undefined;
    try {
      const profile = await getProfile(auth);
      stripeCustomerId = profile.stripeCustomerId;
    } catch {
      return NextResponse.json({ message: "Invalid token" }, { status: 401 });
    }

    if (!stripeCustomerId) {
      return NextResponse.json(
        { message: "No Stripe customer found. Please subscribe first." },
        { status: 400 }
      );
    }

    const origin = req.headers.get("origin") || "https://slotitnow.com";

    const stripe = getStripe();

    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${origin}/billing`,
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("Stripe portal error:", err);
    return NextResponse.json(
      { message: "Failed to create portal session" },
      { status: 500 }
    );
  }
}
