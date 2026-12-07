"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { getRecaptchaToken, loadRecaptcha } from "@/lib/recaptcha";
import { Loader2, Eye, EyeOff } from "lucide-react";
import Image from "next/image";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Redirect if already logged in (only after auth finishes loading)
  useEffect(() => {
    if (!loading && user) router.push("/overview");
  }, [loading, user, router]);

  // Load reCAPTCHA on mount
  useEffect(() => {
    loadRecaptcha().catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      // reCAPTCHA v3 verification
      const recaptchaToken = await getRecaptchaToken("login").catch(() => "");
      if (!recaptchaToken) {
        setError("reCAPTCHA verification failed. Please try again.");
        setSubmitting(false);
        return;
      }

      await signIn(email, password);
      router.push("/overview");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("user-not-found") || msg.includes("wrong-password") || msg.includes("invalid-credential")) {
        setError("Invalid email or password.");
      } else if (msg.includes("too-many-requests")) {
        setError("Too many attempts. Please try again later.");
      } else if (msg.includes("network-request-failed")) {
        setError("Network error. Please check your connection and try again.");
      } else {
        setError("Unable to log in. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8">
          <Link href="/" className="inline-flex items-center gap-2 justify-center mb-2">
            <Image src="/mark-dark.svg" alt="SlotIt" width={36} height={36} className="w-9 h-9" />
            <span className="text-2xl sm:text-3xl font-bold">
              Slot<span className="text-gold">It</span>
            </span>
          </Link>
          <p className="text-sm sm:text-base text-muted-foreground">Welcome back</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-card border border-border rounded-2xl p-5 sm:p-8 space-y-4 sm:space-y-5"
        >
          {error && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive rounded-lg px-4 py-3 text-sm">
              {error}
            </div>
          )}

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
            <label className="block text-sm font-medium mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 pr-11 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="Your password"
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

          <div className="flex justify-end">
            <button
              type="button"
              disabled={resetting}
              onClick={async () => {
                if (!email) { setError("Enter your email to reset password."); return; }
                setResetting(true);
                try {
                  await fetch("/api/auth?path=user", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, action: "forgot_password" }),
                  });
                  setResetSent(true);
                  setError("");
                } catch {
                  setError("Unable to send reset email. Please try again.");
                } finally {
                  setResetting(false);
                }
              }}
              className="text-sm text-accent hover:underline"
            >
              {resetting ? "Sending…" : "Forgot password?"}
            </button>
          </div>

          {resetSent && (
            <div className="bg-green-500/10 border border-green-500/20 text-green-500 rounded-lg px-4 py-3 text-sm">
              Password reset email sent. Check your inbox.
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 py-3 rounded-lg font-medium transition flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Logging in…
              </>
            ) : (
              "Log In"
            )}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Sign up free
            </Link>
          </p>
        </form>

        <p className="text-xs text-muted-foreground text-center mt-4">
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
    </main>
  );
}
