import type { Metadata } from "next";
import { adminDb } from "@/lib/firebase-admin";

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
    }
  } catch {
    // fall back to username
  }

  const title = `Book a time with ${displayName}`;
  const description = bio
    ? `${bio} — Book the next open slot with ${displayName} on SlotIt.`
    : `Book the next open slot with ${displayName}. Right now.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      url: `https://slotitnow.com/${username}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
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
