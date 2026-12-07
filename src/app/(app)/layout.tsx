"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/contexts/AuthContext";
import {
  LayoutDashboard,
  Calendar,
  Sparkles,
  Settings,
  CreditCard,
  LogOut,
  Loader2,
  Copy,
  ExternalLink,
  Menu,
  X,
  Store,
  Brush,
} from "lucide-react";
import { toast } from "sonner";

const sidebarItems = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/events", label: "Meeting Types", icon: Sparkles },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/brand", label: "Brand", icon: Brush },
  { href: "/apps", label: "App Store", icon: Store },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/billing", label: "Billing", icon: CreditCard },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, loading, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Protect dashboard routes
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  // Use primary brandId as the booking slug, fall back to username
  const bookingSlug = profile?.brandId || profile?.username || null;
  const bookingUrl = bookingSlug
    ? `slotitnow.com/${bookingSlug}`
    : null;

  function copyBookingUrl() {
    if (bookingUrl) {
      navigator.clipboard.writeText(`https://${bookingUrl}`);
      toast.success("Booking link copied!");
    }
  }

  async function handleSignOut() {
    await signOut();
    router.push("/");
  }

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="p-5 sm:p-6 border-b border-border flex items-center justify-between">
        <Link href="/overview" className="flex items-center gap-2">
          <Image
            src="/mark-dark.svg"
            alt="SlotIt"
            width={28}
            height={28}
            className="w-7 h-7"
          />
          <span className="text-lg font-bold">
            Slot<span className="text-gold">It</span>
          </span>
        </Link>
        {/* Close button (mobile only) */}
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 text-muted-foreground hover:text-foreground transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Booking URL */}
      {bookingUrl && (
        <div className="px-4 py-3 border-b border-border">
          <p className="text-xs text-muted-foreground mb-1">
            Your booking link
          </p>
          <div className="flex items-center gap-1">
            <code className="text-xs text-accent truncate flex-1">
              {bookingUrl}
            </code>
            <button
              onClick={copyBookingUrl}
              className="p-1 hover:bg-accent/20 rounded transition"
              title="Copy link"
            >
              <Copy className="w-3 h-3 text-muted-foreground" />
            </button>
            <Link
              href={`/${bookingSlug}`}
              target="_blank"
              className="p-1 hover:bg-accent/20 rounded transition"
              title="Open booking page"
            >
              <ExternalLink className="w-3 h-3 text-muted-foreground" />
            </Link>
          </div>
        </div>
      )}

      {/* Nav Items */}
      <nav className="flex-1 p-3 space-y-1">
        {sidebarItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/overview" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/10"
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User + Sign Out */}
      <div className="p-4 border-t border-border">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary text-sm font-bold">
            {profile?.displayName?.[0]?.toUpperCase() || "?"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              {profile?.displayName || user.email}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {profile?.plan === "free"
                ? "Free Plan"
                : profile?.plan === "pro"
                ? "Pro Plan"
                : "Team Plan"}
            </p>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition w-full px-2 py-1.5 rounded-lg hover:bg-accent/10"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background flex">
      {/* Mobile header bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-card border-b border-border px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-1.5 -ml-1 text-muted-foreground hover:text-foreground transition"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Image
            src="/mark-dark.svg"
            alt="SlotIt"
            width={24}
            height={24}
            className="w-6 h-6"
          />
          <span className="text-sm font-bold">
            Slot<span className="text-gold">It</span>
          </span>
        </div>
        <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold">
          {profile?.displayName?.[0]?.toUpperCase() || "?"}
        </div>
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed lg:static inset-y-0 left-0 z-50
          w-64 bg-card border-r border-border flex flex-col
          transform transition-transform duration-200 ease-out
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0
        `}
      >
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto pt-14 lg:pt-0 flex flex-col min-h-0">
        <div className="flex-1 flex flex-col p-4 sm:p-6 lg:p-8 min-h-0">{children}</div>
      </main>
    </div>
  );
}
