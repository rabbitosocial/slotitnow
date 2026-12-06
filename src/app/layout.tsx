import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Slot It - Smart Scheduling for Modern Teams",
  description:
    "Book meetings effortlessly. No back-and-forth. Just share your link and let people pick a time that works.",
  keywords: [
    "scheduling",
    "calendar",
    "booking",
    "meetings",
    "calendly alternative",
  ],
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
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
      >
        <Providers>
          {children}
          <footer className="text-center py-6 text-sm text-muted-foreground border-t border-border">
            Powered by{" "}
            <a
              href="https://rabbito.social"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:text-primary underline transition"
            >
              Rabbito
            </a>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
