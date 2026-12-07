import type { Metadata } from "next";
import { connection } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  await connection(); // opt into dynamic rendering — Firestore Admin uses crypto.randomBytes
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

      // Always try fetching brand data for the slug (covers username-as-brand, brands array, and brandId matches)
      const resolvedBrand = data.brandId || slug;
      try {
        const brandRes = await fetch(`https://brand-687531867017.northamerica-northeast1.run.app?brandId=${encodeURIComponent(resolvedBrand)}`);
        if (brandRes.ok) {
          const brandData = (await brandRes.json()) as { name?: string; slogan?: string; signatureName?: string; signatureTitle?: string };
          // Use signatureName from brand as the person's display name
          if (brandData.signatureName) {
            displayName = brandData.signatureName;
          }
          // Append brand name if different from displayName
          if (brandData.name && brandData.name !== displayName && brandData.name !== resolvedBrand) {
            displayName = `${displayName} — ${brandData.name}`;
          }
          // Use signatureTitle or slogan as bio fallback
          if (brandData.signatureTitle && !bio) {
            bio = brandData.name ? `${brandData.signatureTitle}, ${brandData.name}` : brandData.signatureTitle;
          } else if (brandData.slogan && !bio) {
            bio = brandData.slogan;
          }
        }
      } catch { /* non-critical */ }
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
