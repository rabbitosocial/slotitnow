import Link from "next/link";
import { STRIPE_PRODUCTS } from "@/lib/stripe";

function CheckIcon() {
  return (
    <svg className="w-5 h-5 text-purple-400 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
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
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      <div className="max-w-6xl mx-auto px-6 py-20">
        <nav className="flex items-center justify-between mb-20">
          <Link href="/">
            <h1 className="text-2xl font-bold">
              Slot<span className="text-purple-400">It</span>
            </h1>
          </Link>
          <div className="flex gap-4 items-center">
            <Link href="/login" className="text-gray-300 hover:text-white transition">
              Log in
            </Link>
            <Link
              href="/signup"
              className="bg-purple-600 hover:bg-purple-700 px-5 py-2 rounded-lg font-medium transition"
            >
              Get Started
            </Link>
          </div>
        </nav>

        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-xl text-gray-300">
            Start free. Upgrade when you need more.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`rounded-2xl p-8 ${
                tier.highlighted
                  ? "bg-purple-600/20 border-2 border-purple-500 relative"
                  : "bg-white/5 border border-gray-700"
              }`}
            >
              {tier.highlighted && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-purple-600 text-sm font-medium px-4 py-1 rounded-full">
                  Most Popular
                </div>
              )}
              <h3 className="text-2xl font-bold mb-2">{tier.name}</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">
                  {tier.price === 0 ? "Free" : `$${tier.price}`}
                </span>
                {tier.price > 0 && (
                  <span className="text-gray-400">/month</span>
                )}
              </div>
              <ul className="space-y-3 mb-8">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <CheckIcon />
                    <span className="text-gray-300">{feature}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={`block text-center py-3 rounded-lg font-medium transition ${
                  tier.highlighted
                    ? "bg-purple-600 hover:bg-purple-700"
                    : "bg-white/10 hover:bg-white/20"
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
