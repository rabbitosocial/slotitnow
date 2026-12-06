"use client";

import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import {
  Zap,
  Mail,
  ShieldCheck,
  Bot,
  Calendar,
  Share2,
  Video,
} from "lucide-react";

export default function Home() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <div className="max-w-6xl mx-auto px-6 pt-8">
        <Navbar />
      </div>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-24">
        {/* Badge */}
        <div className="flex justify-center mb-8">
          <span className="inline-flex items-center gap-2 bg-primary/10 text-primary text-sm font-medium px-4 py-1.5 rounded-full border border-primary/20">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            New: Now mode is here
          </span>
        </div>

        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left — Copy */}
          <div>
            <h1 className="text-5xl md:text-6xl font-bold leading-tight mb-6">
              Book the next open slot.{" "}
              <span className="text-primary">Right now.</span>
            </h1>
            <p className="text-xl text-muted-foreground mb-8 max-w-lg">
              SlotIt shows when you are free this minute, not just next week.
              Share one link and start talking in minutes, or let people grab the
              next opening.
            </p>
            <div className="flex flex-wrap gap-4 mb-8">
              <Link
                href="/signup"
                className="bg-primary text-primary-foreground hover:opacity-90 px-8 py-3 rounded-lg font-medium text-lg transition"
              >
                Create your free link
              </Link>
              <Link
                href="#how-it-works"
                className="border border-border hover:border-accent hover:text-accent px-8 py-3 rounded-lg font-medium text-lg transition"
              >
                See how it works
              </Link>
            </div>
            <p className="text-sm text-muted-foreground">
              Free plan forever. No card needed. Works with Google and Outlook
              calendars.
            </p>
          </div>

          {/* Right — Booking Card Preview */}
          <div className="flex justify-center lg:justify-end">
            <div className="bg-card border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl shadow-primary/5">
              {/* Profile */}
              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-lg">
                  YN
                </div>
                <div>
                  <p className="font-semibold">Your Name</p>
                  <p className="text-sm text-muted-foreground">
                    Intro call · 15 min · Video
                  </p>
                </div>
              </div>

              {/* Now Mode Badge */}
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 text-green-500 text-sm font-medium px-3 py-1.5 rounded-lg">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  Available now
                </div>
                <span className="text-sm text-accent font-medium">
                  Talk in 5 min
                </span>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground">
                  Or pick a time today
                </span>
                <div className="flex-1 h-px bg-border" />
              </div>

              {/* Time Slots */}
              <div className="grid grid-cols-4 gap-2 mb-5">
                {["1:30", "2:00", "2:45", "4:15"].map((time) => (
                  <button
                    key={time}
                    className={`py-2 rounded-lg text-sm font-medium transition ${
                      time === "2:00"
                        ? "bg-primary text-primary-foreground"
                        : "bg-background border border-border hover:border-accent text-foreground"
                    }`}
                  >
                    {time}
                  </button>
                ))}
              </div>

              {/* Confirm */}
              <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 text-center">
                <p className="text-sm text-primary font-medium">
                  ✓ Slot it in for 2:00
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Integration Logos */}
        <div className="mt-20 text-center">
          <p className="text-sm text-muted-foreground mb-6">Connects with</p>
          <div className="flex flex-wrap justify-center gap-8 items-center text-muted-foreground">
            {[
              "Google Calendar",
              "Outlook",
              "Zoom",
              "Google Meet",
              "Slack",
              "Stripe",
            ].map((name) => (
              <span
                key={name}
                className="text-sm font-medium bg-card border border-border px-4 py-2 rounded-lg"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-card border-y border-border py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Everything Calendly does,
              <br />
              plus the part it forgot:{" "}
              <span className="text-primary">now.</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-background border border-border rounded-xl p-8">
              <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center mb-5">
                <Zap className="w-6 h-6 text-green-500" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Now mode</h3>
              <p className="text-muted-foreground">
                A live &ldquo;available now&rdquo; badge on your page. Visitors can start a
                call in minutes or grab your next opening.
              </p>
            </div>

            <div className="bg-background border border-border rounded-xl p-8">
              <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center mb-5">
                <Mail className="w-6 h-6 text-accent" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Slots in your email</h3>
              <p className="text-muted-foreground">
                Drop real, clickable times into Gmail or Outlook. They book
                without ever opening a page.
              </p>
            </div>

            <div className="bg-background border border-border rounded-xl p-8">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-5">
                <ShieldCheck className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Fewer no-shows</h3>
              <p className="text-muted-foreground">
                Text reminders that ask people to confirm, a running late
                button, and optional deposits.
              </p>
            </div>

            <div className="bg-background border border-border rounded-xl p-8">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center mb-5">
                <Bot className="w-6 h-6 text-blue-500" />
              </div>
              <h3 className="text-xl font-semibold mb-2">AI can book you</h3>
              <p className="text-muted-foreground">
                Let assistants find and book your open slots through our API,
                with the same rules you set.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Three steps. Zero back and forth.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <Calendar className="w-8 h-8 text-primary" />
              </div>
              <div className="text-sm font-bold text-primary mb-2">1</div>
              <h3 className="text-xl font-semibold mb-2">
                Connect your calendar
              </h3>
              <p className="text-muted-foreground">
                Google or Outlook. SlotIt reads when you are busy and never
                double books you.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center mx-auto mb-6">
                <Share2 className="w-8 h-8 text-accent" />
              </div>
              <div className="text-sm font-bold text-accent mb-2">2</div>
              <h3 className="text-xl font-semibold mb-2">Share your link</h3>
              <p className="text-muted-foreground">
                Put it in your bio, email signature or a chat. Or paste slots
                right into a message.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-green-500/10 flex items-center justify-center mx-auto mb-6">
                <Video className="w-8 h-8 text-green-500" />
              </div>
              <div className="text-sm font-bold text-green-500 mb-2">3</div>
              <h3 className="text-xl font-semibold mb-2">Meet now or later</h3>
              <p className="text-muted-foreground">
                People talk to you right away when you are free, or slot in the
                next opening.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="bg-card border-y border-border py-24">
        <div className="max-w-6xl mx-auto px-6">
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
            <div className="bg-background border border-border rounded-2xl p-8">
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
              </ul>
              <Link
                href="/signup"
                className="block text-center py-3 rounded-lg font-medium transition bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
              >
                Start free
              </Link>
            </div>

            {/* Pro */}
            <div className="bg-background border-2 border-primary rounded-2xl p-8 relative">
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
                  <span className="text-primary">✓</span> Several calendars
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-primary">✓</span> No SlotIt branding
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-primary">✓</span> Text reminders &
                  payments
                </li>
              </ul>
              <Link
                href="/signup"
                className="block text-center py-3 rounded-lg font-medium transition bg-primary text-primary-foreground hover:opacity-90"
              >
                Go Pro
              </Link>
            </div>

            {/* Team */}
            <div className="bg-background border border-border rounded-2xl p-8">
              <h3 className="text-2xl font-bold mb-1">Team</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">$29.99</span>
                <span className="text-muted-foreground"> / workspace</span>
              </div>
              <ul className="space-y-3 mb-8 text-muted-foreground">
                <li className="flex items-center gap-2">
                  <span className="text-primary">✓</span> Up to 10 people
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-primary">✓</span> Round-robin & routing
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-primary">✓</span> Shared booking pages
                </li>
              </ul>
              <Link
                href="/signup"
                className="block text-center py-3 rounded-lg font-medium transition bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
              >
                Talk to us
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            Stop sending links.
            <br />
            <span className="text-primary">Start meeting.</span>
          </h2>
          <p className="text-lg text-muted-foreground mb-8">
            Your SlotIt page is ready in about a minute.
          </p>
          <Link
            href="/signup"
            className="inline-block bg-primary text-primary-foreground hover:opacity-90 px-10 py-4 rounded-lg font-medium text-lg transition"
          >
            Create your free link
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-6xl mx-auto px-6 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {/* Brand */}
            <div>
              <h3 className="text-xl font-bold mb-4">
                Slot<span className="text-primary">It</span>
              </h3>
              <p className="text-sm text-muted-foreground">SLOTITNOW.COM</p>
            </div>

            {/* Product */}
            <div>
              <h4 className="font-semibold mb-3 text-sm">Product</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    Features
                  </Link>
                </li>
                <li>
                  <Link
                    href="/pricing"
                    className="hover:text-foreground transition"
                  >
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    For teams
                  </Link>
                </li>
              </ul>
            </div>

            {/* Company */}
            <div>
              <h4 className="font-semibold mb-3 text-sm">Company</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    About
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    Blog
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h4 className="font-semibold mb-3 text-sm">Legal</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    Privacy
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-foreground transition">
                    Terms
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-border flex items-center justify-between text-sm text-muted-foreground">
            <p>© 2026 SlotIt. All rights reserved.</p>
            <p>
              Powered by{" "}
              <a
                href="https://rabbito.social"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:text-primary underline transition"
              >
                Rabbito
              </a>
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
