import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Slot It - Smart Scheduling for Modern Teams",
  description:
    "Book meetings effortlessly. No back-and-forth. Just share your link and let people pick a time that works.",
  keywords: ["scheduling", "calendar", "booking", "meetings", "calendly alternative"],
  openGraph: {
    title: "Slot It - Smart Scheduling",
    description: "Book meetings effortlessly. No back-and-forth.",
    url: "https://slotitnow.com",
    siteName: "Slot It",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        {children}
        <footer className="text-center py-4 text-sm text-gray-400">
          Powered by{" "}
          <a
            href="https://rabbito.social"
            target="_blank"
            rel="noopener noreferrer"
            className="text-gray-500 hover:text-gray-700 underline"
          >
            Rabbito
          </a>
        </footer>
      </body>
    </html>
  );
}
