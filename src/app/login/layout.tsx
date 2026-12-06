import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Log In",
  description:
    "Log in to your SlotIt account. Manage your availability, view your calendar, and start booking meetings instantly.",
  openGraph: {
    title: "Log In | SlotIt",
    description:
      "Log in to manage your meetings and availability on SlotIt.",
    url: "https://slotitnow.com/login",
  },
  robots: { index: false, follow: true },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
