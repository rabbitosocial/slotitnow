import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Providers } from "@/components/Providers";
import { JsonLd } from "@/components/JsonLd";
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
  metadataBase: new URL("https://slotitnow.com"),
  title: {
    default: "SlotIt: Book the next open slot. Right now.",
    template: "%s | SlotIt",
  },
  description:
    "SlotIt shows when you're free right now. Share one link, start talking in minutes, or let people grab your next opening. Free to start.",
  keywords: [
    "scheduling",
    "calendar",
    "booking",
    "meetings",
    "calendly alternative",
    "now mode",
    "instant booking",
    "real-time availability",
    "meeting scheduler",
    "free scheduling tool",
    "book a meeting",
    "slotitnow",
  ],
  applicationName: "SlotIt",
  authors: [{ name: "Rabbito Social", url: "https://rabbito.social" }],
  creator: "Rabbito Social",
  publisher: "Rabbito Social",
  generator: "Next.js",
  referrer: "origin-when-cross-origin",
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon-180.png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    siteName: "SlotIt",
    url: "https://slotitnow.com",
    title: "SlotIt: Book the next open slot. Right now.",
    description:
      "Make meeting easy for everyone, on both sides of the link. Share one link and start talking in minutes.",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "The SlotIt logo, a calendar with a booked time slot, above the line Book the next open slot. Right now.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SlotIt: Book the next open slot. Right now.",
    description:
      "Make meeting easy for everyone, on both sides of the link.",
    images: {
      url: "/og-image.png",
      alt: "The SlotIt logo above the line Book the next open slot. Right now.",
    },
  },
  alternates: {
    canonical: "https://slotitnow.com",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  category: "productivity",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFF7E6" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0D0B" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <JsonLd />
      </head>
      {process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && (
        <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      )}
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
      >
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
