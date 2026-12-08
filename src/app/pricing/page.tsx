"use client";

import Link from "next/link";
import { Navbar } from "@/components/Navbar";

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-6 pt-8">
        <Navbar />
      </div>

      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            Simple, flat pricing
          </h2>
          <p className="text-lg text-muted-foreground">
            Teams pay per workspace, not per seat.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {/* Free */}
          <div className="bg-card border border-border rounded-2xl p-8">
            <h3 className="text-2xl font-bold mb-1">Free</h3>
            <div className="mb-6">
              <span className="text-4xl font-bold">$0</span>
            </div>
            <ul className="space-y-3 mb-8 text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> One calendar
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Unlimited bookings
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Now mode
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Public booking page
              </li>
            </ul>
            <Link
              href="/signup?plan=free"
              className="block text-center py-3 rounded-lg font-medium transition bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
            >
              Start free
            </Link>
          </div>

          {/* Pro */}
          <div className="bg-card border-2 border-primary rounded-2xl p-8 relative">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-sm font-medium px-4 py-1 rounded-full">
              Most popular
            </div>
            <h3 className="text-2xl font-bold mb-1">Pro</h3>
            <div className="mb-6">
              <span className="text-4xl font-bold">$9.99</span>
              <span className="text-muted-foreground"> / month</span>
            </div>
            <ul className="space-y-3 mb-8 text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Everything in Free
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Several calendars
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> No SlotIt branding
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Text reminders &amp;
                payments
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Slots in your email
              </li>
            </ul>
            <Link
              href="/signup?plan=pro"
              className="block text-center py-3 rounded-lg font-medium transition bg-primary text-primary-foreground hover:opacity-90"
            >
              Go Pro
            </Link>
          </div>

          {/* Team */}
          <div className="bg-card border border-border rounded-2xl p-8">
            <h3 className="text-2xl font-bold mb-1">Team</h3>
            <div className="mb-6">
              <span className="text-4xl font-bold">$29.99</span>
              <span className="text-muted-foreground"> / workspace</span>
            </div>
            <ul className="space-y-3 mb-8 text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Everything in Pro
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Up to 10 people
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Round-robin &amp;
                routing
              </li>
              <li className="flex items-center gap-2">
                <span className="text-primary">✓</span> Shared booking pages
              </li>
            </ul>
            <Link
              href="/signup?plan=team"
              className="block text-center py-3 rounded-lg font-medium transition bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
            >
              Start Team
            </Link>
          </div>
        </div>

        <p className="text-sm text-muted-foreground text-center mt-8">
          All plans include reCAPTCHA protection. Payments processed securely by
          Stripe.
        </p>
      </div>
    </main>
  );
}
