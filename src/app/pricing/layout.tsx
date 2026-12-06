import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "SlotIt plans and pricing. Free to start — upgrade when you need more. Making it convenient to meet to and for everyone.",
  openGraph: {
    title: "Pricing | SlotIt",
    description:
      "SlotIt plans and pricing. Free to start, upgrade when you need more.",
    url: "https://slotitnow.com/pricing",
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
