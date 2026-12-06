"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";

export function Navbar() {
  const { user, loading } = useAuth();

  return (
    <nav className="flex items-center justify-between mb-12">
      <Link href="/">
        <h1 className="text-2xl font-bold">
          Slot<span className="text-primary">It</span>
        </h1>
      </Link>
      <div className="hidden md:flex gap-6 items-center text-sm">
        <Link
          href="/#features"
          className="text-muted-foreground hover:text-foreground transition"
        >
          Features
        </Link>
        <Link
          href="/#how-it-works"
          className="text-muted-foreground hover:text-foreground transition"
        >
          How it works
        </Link>
        <Link
          href="/pricing"
          className="text-muted-foreground hover:text-foreground transition"
        >
          Pricing
        </Link>
      </div>
      <div className="flex gap-3 items-center">
        {!loading && (
          <>
            {user ? (
              <Link
                href="/dashboard"
                className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2 rounded-lg font-medium text-sm transition"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-muted-foreground hover:text-foreground transition text-sm"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2 rounded-lg font-medium text-sm transition"
                >
                  Get your link
                </Link>
              </>
            )}
          </>
        )}
      </div>
    </nav>
  );
}
