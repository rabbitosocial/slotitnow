"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { getRecaptchaToken, loadRecaptcha } from "@/lib/recaptcha";
import { STRIPE_PRODUCTS } from "@/lib/stripe";
import { Loader2, Eye, EyeOff, Check, Sparkles, Crown, ArrowLeft } from "lucide-react";
import Image from "next/image";

type PlanKey = "free" | "pro" | "team";

const PLAN_ICONS: Record<PlanKey, typeof Check> = {
  free: Check,
  pro: Sparkles,
  team: Crown,
};

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signUp, getToken } = useAuth();

  const rawPlan = searchParams.get("plan");
  const checkoutCancelled = searchParams.get("checkout") === "cancelled";
  const initialPlan: PlanKey =
    rawPlan === "pro" || rawPlan === "team" ? rawPlan : "free";

  const [selectedPlan, setSelectedPlan] = useState<PlanKey>(initialPlan);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<
    "idle" | "checking" | "available" | "taken"
  >("idle");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"form" | "redirecting">("form");

  // Redirect if already logged in (and not in a checkout-cancelled state)
  useEffect(() => {
    if (user && !checkoutCancelled) router.push("/overview");
  }, [user, router, checkoutCancelled]);

  // Load reCAPTCHA on mount
  useEffect(() => {
    loadRecaptcha().catch(() => {});
  }, []);

  // Check username availability (debounced)
  useEffect(() => {
    if (username.length < 3) {
      setUsernameStatus("idle");
      return;
    }
    const slug = username.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (slug !== username.toLowerCase()) return;

    setUsernameStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/meetings/username?slug=${slug}`);
        const data = await res.json();
        setUsernameStatus(data.available ? "available" : "taken");
      } catch {
        setUsernameStatus("idle");
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [username]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const slug = username.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (slug.length < 3) {
      setError("Username must be at least 3 characters (letters, numbers, hyphens)");
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      setError("First and last name are required");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (usernameStatus === "taken") {
      setError("Username is already taken");
      return;
    }

    setSubmitting(true);
    try {
      const recaptchaToken = await getRecaptchaToken("signup").catch(() => "");
      if (!recaptchaToken) {
        setError("reCAPTCHA verification failed. Please try again.");
        setSubmitting(false);
        return;
      }

      const displayName = `${firstName.trim()} ${lastName.trim()}`;
      await signUp(email, password, displayName, slug, firstName.trim(), lastName.trim());

      // For free plan, go straight to overview
      if (selectedPlan === "free") {
        router.push("/overview");
        return;
      }

      // For paid plans, redirect to Stripe Checkout
      setStep("redirecting");
      const token = getToken();
      if (!token) {
        setError("Authentication error. Please try logging in.");
        setStep("form");
        setSubmitting(false);
        return;
      }

      const checkoutRes = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan: selectedPlan }),
      });

      const checkoutData = await checkoutRes.json();

      if (!checkoutRes.ok || !checkoutData.url) {
        // Stripe checkout failed — user is still created as free
        console.error("Stripe checkout error:", checkoutData.message);
        setError(
          "Account created! But we couldn't start the payment process. You can upgrade from your billing page."
        );
        setStep("form");
        setSubmitting(false);
        // Redirect to overview after a moment so they can upgrade from billing
        setTimeout(() => router.push("/overview"), 3000);
        return;
      }

      // Redirect to Stripe Checkout
      window.location.href = checkoutData.url;
    } catch (err: unknown) {
      setStep("form");
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("EMAIL_EXISTS") || msg.includes("email-already-in-use")) {
        setError("An account with this email already exists.");
      } else if (msg.includes("WEAK_PASSWORD") || msg.includes("weak-password")) {
        setError("Password is too weak. Please choose a stronger one.");
      } else if (msg.includes("TOO_MANY_ATTEMPTS") || msg.includes("too-many-requests")) {
        setError("Too many attempts. Please try again later.");
      } else {
        setError("Unable to create account. Please try again.");
      }
    } finally {
      if (step === "form") setSubmitting(false);
    }
  }

  const planProduct = STRIPE_PRODUCTS[selectedPlan];
  const PlanIcon = PLAN_ICONS[selectedPlan];

  if (step === "redirecting") {
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center px-4">
        <div className="text-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
          <h2 className="text-xl font-semibold">Setting up your {planProduct.name} plan…</h2>
          <p className="text-muted-foreground">Redirecting you to secure payment</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <Link href="/" className="inline-flex items-center gap-2 justify-center mb-2">
            <Image src="/mark-dark.svg" alt="SlotIt" width={36} height={36} className="w-9 h-9" />
            <span className="text-2xl sm:text-3xl font-bold">
              Slot<span className="text-gold">It</span>
            </span>
          </Link>
          <p className="text-sm sm:text-base text-muted-foreground">
            Create your account
          </p>
        </div>

        {/* Plan Selector */}
        <div className="grid grid-cols-3 gap-2 mb-6">
          {(["free", "pro", "team"] as PlanKey[]).map((plan) => {
            const product = STRIPE_PRODUCTS[plan];
            const Icon = PLAN_ICONS[plan];
            const isSelected = selectedPlan === plan;
            return (
              <button
                key={plan}
                type="button"
                onClick={() => setSelectedPlan(plan)}
                className={`relative rounded-xl p-3 text-center transition-all ${
                  isSelected
                    ? "bg-primary/10 border-2 border-primary"
                    : "bg-card border border-border hover:border-primary/40"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mx-auto mb-1 ${
                    isSelected ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <div className="text-sm font-semibold">{product.name}</div>
                <div className="text-xs text-muted-foreground">
                  {product.price === 0 ? "$0" : `$${product.price}/mo`}
                </div>
                {plan === "pro" && (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[10px] font-medium px-2 py-0.5 rounded-full">
                    Popular
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected plan features */}
        <div className="bg-card/50 border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center gap-2 mb-2">
            <PlanIcon className="w-4 h-4 text-primary" />
            <span className="font-medium text-sm">{planProduct.name} plan includes:</span>
          </div>
          <ul className="space-y-1">
            {planProduct.features.map((f) => (
              <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Check className="w-3 h-3 text-primary flex-shrink-0" />
                {f}
              </li>
            ))}
          </ul>
        </div>

        {checkoutCancelled && (
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-lg px-4 py-3 text-sm mb-4">
            Payment was cancelled. You can try again or start with the free plan.
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-card border border-border rounded-2xl p-5 sm:p-8 space-y-4 sm:space-y-5"
        >
          {error && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg px-4 py-3 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">First Name</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="First"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Last Name</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="Last"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 pr-11 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="At least 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Username</label>
            <div className="flex items-center bg-background border border-border rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-accent">
              <span className="text-muted-foreground text-sm pl-4 pr-1 select-none">
                slotitnow.com/
              </span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }
                className="flex-1 bg-transparent py-2.5 pr-4 text-foreground placeholder:text-muted-foreground focus:outline-none"
                placeholder="yourname"
              />
            </div>
            {usernameStatus === "checking" && (
              <p className="text-xs text-muted-foreground mt-1">Checking…</p>
            )}
            {usernameStatus === "available" && (
              <p className="text-xs text-green-500 mt-1">✓ Available</p>
            )}
            {usernameStatus === "taken" && (
              <p className="text-xs text-destructive mt-1">✗ Already taken</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || usernameStatus === "taken"}
            className="w-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 py-3 rounded-lg font-medium transition flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating account…
              </>
            ) : selectedPlan === "free" ? (
              "Create Free Account"
            ) : (
              <>
                Create Account & Subscribe — ${STRIPE_PRODUCTS[selectedPlan].price}/mo
              </>
            )}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline">
              Log in
            </Link>
          </p>
        </form>

        <div className="flex items-center justify-center gap-4 mt-4">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition"
          >
            <ArrowLeft className="w-3 h-3" />
            Compare plans
          </Link>
          <p className="text-xs text-muted-foreground">
            Protected by reCAPTCHA.{" "}
            <a href="https://policies.google.com/privacy" className="underline">
              Privacy
            </a>{" "}
            &{" "}
            <a href="https://policies.google.com/terms" className="underline">
              Terms
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background text-foreground flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </main>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
