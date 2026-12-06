import Link from "next/link";
import { STRIPE_PRODUCTS } from "@/lib/stripe";

function CheckIcon() {
  return (
    <svg className="w-5 h-5 text-primary flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default function PricingPage() {
  const tiers = [
    {
      ...STRIPE_PRODUCTS.free,
      cta: "Get Started",
      highlighted: false,
    },
    {
      ...STRIPE_PRODUCTS.pro,
      cta: "Start Pro",
      highlighted: true,
    },
    {
      ...STRIPE_PRODUCTS.team,
      cta: "Start Team",
      highlighted: false,
    },
  ];

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-6 py-20">
        <nav className="flex items-center justify-between mb-20">
          <Link href="/">
            <h1 className="text-2xl font-bold">
              Slot<span className="text-primary">It</span>
            </h1>
          </Link>
          <div className="flex gap-4 items-center">
            <Link href="/login" className="text-muted-foreground hover:text-foreground transition">
              Log in
            </Link>
            <Link
              href="/signup"
              className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2 rounded-lg font-medium transition"
            >
              Get Started
            </Link>
          </div>
        </nav>

        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-xl text-muted-foreground">
            Start free. Upgrade when you need more.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`rounded-2xl p-8 ${
                tier.highlighted
                  ? "bg-card border-2 border-primary relative"
                  : "bg-card border border-border"
              }`}
            >
              {tier.highlighted && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-sm font-medium px-4 py-1 rounded-full">
                  Most Popular
                </div>
              )}
              <h3 className="text-2xl font-bold mb-2">{tier.name}</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">
                  {tier.price === 0 ? "Free" : `$${tier.price}`}
                </span>
                {tier.price > 0 && (
                  <span className="text-muted-foreground">/month</span>
                )}
              </div>
              <ul className="space-y-3 mb-8">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <CheckIcon />
                    <span className="text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={`block text-center py-3 rounded-lg font-medium transition ${
                  tier.highlighted
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                {tier.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
