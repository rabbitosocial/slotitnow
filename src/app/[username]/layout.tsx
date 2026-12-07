import type { Metadata } from "next";
import { adminDb } from "@/lib/firebase-admin";

// Firestore Admin SDK uses crypto.randomBytes which Next.js 16 blocks
// during static prerendering. Force dynamic rendering for this route.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const slug = username.toLowerCase();

  let displayName = username;
  let bio = "";

  try {
    let snap = await adminDb
      .collection("users")
      .where("username", "==", slug)
      .limit(1)
      .get();

    if (snap.empty) {
      snap = await adminDb
        .collection("users")
        .where("brands", "array-contains", slug)
        .limit(1)
        .get();
    }

    if (snap.empty) {
      snap = await adminDb
        .collection("users")
        .where("brandId", "==", slug)
        .limit(1)
        .get();
    }

    if (!snap.empty) {
      const data = snap.docs[0].data();
      displayName = data.displayName || username;
      bio = data.bio || "";

      // If slug is a brand, fetch brand name for richer metadata
      const resolvedBrand = data.brands?.includes(slug) || data.brandId === slug ? slug : null;
      if (resolvedBrand) {
        try {
          const brandRes = await fetch(`https://brand-687531867017.northamerica-northeast1.run.app?brandId=${encodeURIComponent(resolvedBrand)}`);
          if (brandRes.ok) {
            const brandData = (await brandRes.json()) as { name?: string };
            if (brandData.name && brandData.name !== resolvedBrand) {
              displayName = `${displayName} — ${brandData.name}`;
            }
          }
        } catch { /* non-critical */ }
      }
    }
  } catch {
    // fall back to username
  }

  const title = `Book a time with ${displayName}`;
  const metaDescription = bio
    ? `${bio}. Book the next open slot with ${displayName} on SlotIt. See their real-time availability, pick a time, and start talking in minutes.`
    : `Book the next open slot with ${displayName} on SlotIt. See their real-time availability, pick a time that works, and start talking in minutes.`;
  const ogDescription = bio
    ? `${bio}. Book a time with ${displayName} on SlotIt. See open slots and schedule instantly.`
    : `See ${displayName}'s real-time availability on SlotIt. Pick an open slot and book a meeting in minutes, no back-and-forth.`;

  return {
    title,
    description: metaDescription,
    openGraph: {
      title,
      description: ogDescription,
      siteName: "SlotIt",
      type: "profile",
      url: `https://slotitnow.com/${username}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: ogDescription,
    },
  };
}

export default function UsernameLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
