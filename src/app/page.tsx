import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <div className="max-w-6xl mx-auto px-6 py-20">
        <nav className="flex items-center justify-between mb-20">
          <h1 className="text-2xl font-bold">
            Slot<span className="text-primary">It</span>
          </h1>
          <div className="flex gap-4 items-center">
            <Link
              href="/pricing"
              className="text-muted-foreground hover:text-foreground transition"
            >
              Pricing
            </Link>
            <Link
              href="/login"
              className="text-muted-foreground hover:text-foreground transition"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2 rounded-lg font-medium transition"
            >
              Get Started — Free
            </Link>
          </div>
        </nav>

        <div className="text-center max-w-3xl mx-auto">
          <h2 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
            Scheduling that{" "}
            <span className="text-primary">just works</span>
          </h2>
          <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
            Share your link. They pick a time. Meeting booked. No back-and-forth
            emails. No double bookings.
          </p>
          <div className="flex gap-4 justify-center">
            <Link
              href="/signup"
              className="bg-primary text-primary-foreground hover:opacity-90 px-8 py-3 rounded-lg font-medium text-lg transition"
            >
              Start for Free
            </Link>
            <Link
              href="/pricing"
              className="border border-border hover:border-accent hover:text-accent px-8 py-3 rounded-lg font-medium text-lg transition"
            >
              See Pricing
            </Link>
          </div>

          {/* Booking URL Preview */}
          <div className="mt-16 bg-card border border-border rounded-2xl p-8 max-w-md mx-auto">
            <p className="text-sm text-muted-foreground mb-2">Your booking link</p>
            <p className="text-lg font-mono">
              slotitnow.com/<span className="text-primary">yourname</span>
            </p>
          </div>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-8 mt-24">
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="text-3xl mb-4">📅</div>
            <h3 className="text-xl font-semibold mb-2">Smart Availability</h3>
            <p className="text-muted-foreground">
              Set your hours. We handle the rest. Connect Google Calendar to
              prevent double bookings.
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="text-3xl mb-4">🔗</div>
            <h3 className="text-xl font-semibold mb-2">One Link, All Meetings</h3>
            <p className="text-muted-foreground">
              Share a single link for all your meeting types. 15-min calls,
              hour-long sessions — you decide.
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="text-3xl mb-4">👥</div>
            <h3 className="text-xl font-semibold mb-2">Team Scheduling</h3>
            <p className="text-muted-foreground">
              Shared calendars, round-robin distribution, and team availability
              views. Built for teams.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
