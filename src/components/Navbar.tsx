"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";

export function Navbar() {
  const { user, loading } = useAuth();

  return (
    <nav className="flex items-center justify-between mb-20">
      <Link href="/">
        <h1 className="text-2xl font-bold">
          Slot<span className="text-primary">It</span>
        </h1>
      </Link>
      <div className="flex gap-4 items-center">
        <Link
          href="/pricing"
          className="text-muted-foreground hover:text-foreground transition"
        >
          Pricing
        </Link>
        {!loading && (
          <>
            {user ? (
              <Link
                href="/dashboard"
                className="bg-primary text-primary-foreground hover:opacity-90 px-5 py-2 rounded-lg font-medium transition"
              >
                Dashboard
              </Link>
            ) : (
              <>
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
              </>
            )}
          </>
        )}
      </div>
    </nav>
  );
}
