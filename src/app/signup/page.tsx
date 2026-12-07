"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore/lite";
import { db } from "@/lib/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { getRecaptchaToken, loadRecaptcha } from "@/lib/recaptcha";
import { Loader2, Eye, EyeOff } from "lucide-react";
import Image from "next/image";

export default function SignupPage() {
  const router = useRouter();
  const { user, signUp } = useAuth();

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

  // Redirect if already logged in
  useEffect(() => {
    if (user) router.push("/overview");
  }, [user, router]);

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
        // Check if username is taken by querying a reserved usernames doc or searching users
        const snap = await getDoc(doc(db, "usernames", slug));
        setUsernameStatus(snap.exists() ? "taken" : "available");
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
      // reCAPTCHA v3 verification
      const recaptchaToken = await getRecaptchaToken("signup").catch(() => "");
      if (!recaptchaToken) {
        setError("reCAPTCHA verification failed. Please try again.");
        setSubmitting(false);
        return;
      }

      const displayName = `${firstName.trim()} ${lastName.trim()}`;
      await signUp(email, password, displayName, slug, firstName.trim(), lastName.trim());

      // Reserve the username
      const { setDoc: setDocFn } = await import("firebase/firestore");
      await setDocFn(doc(db, "usernames", slug), {
        uid: (await import("@/lib/firebase")).auth.currentUser?.uid,
      });

      router.push("/overview");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("email-already-in-use")) {
        setError("An account with this email already exists.");
      } else if (msg.includes("weak-password")) {
        setError("Password is too weak. Please choose a stronger one.");
      } else if (msg.includes("too-many-requests")) {
        setError("Too many attempts. Please try again later.");
      } else if (msg.includes("network-request-failed")) {
        setError("Network error. Please check your connection and try again.");
      } else {
        setError("Unable to create account. Please try again.");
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
          <p className="text-sm sm:text-base text-muted-foreground">
            Create your free account
          </p>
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
            <label className="block text-sm font-medium mb-1.5">
              Username
            </label>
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
            ) : (
              "Create Account"
            )}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline">
              Log in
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
