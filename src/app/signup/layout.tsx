import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign Up",
  description:
    "Create your free SlotIt account. Share one link to let anyone book your next open slot — making it convenient to meet to and for everyone.",
  openGraph: {
    title: "Sign Up | SlotIt",
    description:
      "Create your free SlotIt account. Making it convenient to meet to and for everyone.",
    url: "https://slotitnow.com/signup",
  },
};

export default function SignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
