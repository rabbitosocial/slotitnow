"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/contexts/AuthContext";
import { Menu, X } from "lucide-react";

export function Navbar() {
  const { user, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <nav className="flex items-center justify-between mb-8 md:mb-12 relative">
      {/* Logo */}
      <Link href="/" className="flex items-center gap-2 shrink-0">
        <Image
          src="/mark-dark.svg"
          alt="SlotIt"
          width={48}
          height={48}
          className="w-10 h-10 sm:w-12 sm:h-12"
          priority
        />
        <span className="text-[1.7rem] sm:text-[2rem] font-bold tracking-tight">
          Slot<span className="text-gold">It</span>
        </span>
      </Link>

      {/* Desktop nav links */}
      <div className="hidden md:flex gap-7 items-center text-[15px]">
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

      {/* Desktop auth buttons */}
      <div className="hidden md:flex gap-3 items-center">
        {!loading && (
          <>
            {user ? (
              <Link
                href="/dashboard"
                className="bg-primary text-primary-foreground hover:opacity-90 px-6 py-2.5 rounded-lg font-medium text-[15px] transition"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-muted-foreground hover:text-foreground transition text-[15px]"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="bg-primary text-primary-foreground hover:opacity-90 px-6 py-2.5 rounded-lg font-medium text-[15px] transition"
                >
                  Get your link
                </Link>
              </>
            )}
          </>
        )}
      </div>

      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="md:hidden p-2 -mr-2 text-muted-foreground hover:text-foreground transition"
        aria-label="Toggle menu"
      >
        {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Mobile dropdown */}
      {mobileOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-xl p-4 shadow-xl z-50 md:hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex flex-col gap-3">
            <Link
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="text-muted-foreground hover:text-foreground transition py-2 px-3 rounded-lg hover:bg-muted"
            >
              Features
            </Link>
            <Link
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="text-muted-foreground hover:text-foreground transition py-2 px-3 rounded-lg hover:bg-muted"
            >
              How it works
            </Link>
            <Link
              href="/pricing"
              onClick={() => setMobileOpen(false)}
              className="text-muted-foreground hover:text-foreground transition py-2 px-3 rounded-lg hover:bg-muted"
            >
              Pricing
            </Link>
            <div className="h-px bg-border my-1" />
            {!loading && (
              <>
                {user ? (
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="bg-primary text-primary-foreground hover:opacity-90 px-4 py-2.5 rounded-lg font-medium text-sm transition text-center"
                  >
                    Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="text-muted-foreground hover:text-foreground transition py-2 px-3 rounded-lg hover:bg-muted text-center"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMobileOpen(false)}
                      className="bg-primary text-primary-foreground hover:opacity-90 px-4 py-2.5 rounded-lg font-medium text-sm transition text-center"
                    >
                      Get your link
                    </Link>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
