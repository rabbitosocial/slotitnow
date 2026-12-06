"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import {
  LayoutDashboard,
  Calendar,
  Clock,
  Sparkles,
  Settings,
  CreditCard,
  LogOut,
  Loader2,
  Copy,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";

const sidebarItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/events", label: "Event Types", icon: Sparkles },
  { href: "/dashboard/calendar", label: "Calendar", icon: Calendar },
  { href: "/dashboard/availability", label: "Availability", icon: Clock },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
  { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, loading, signOut } = useAuth();

  // Protect dashboard routes
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  const bookingUrl = profile?.username
    ? `slotitnow.com/${profile.username}`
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

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="w-64 border-r border-border bg-card flex flex-col">
        {/* Logo */}
        <div className="p-6 border-b border-border">
          <Link href="/dashboard">
            <h1 className="text-xl font-bold">
              Slot<span className="text-primary">It</span>
            </h1>
          </Link>
        </div>

        {/* Booking URL */}
        {bookingUrl && (
          <div className="px-4 py-3 border-b border-border">
            <p className="text-xs text-muted-foreground mb-1">Your booking link</p>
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
                href={`/${profile?.username}`}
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
              (item.href !== "/dashboard" && pathname.startsWith(item.href));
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
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="max-w-6xl mx-auto p-8">{children}</div>
      </main>
    </div>
  );
}
