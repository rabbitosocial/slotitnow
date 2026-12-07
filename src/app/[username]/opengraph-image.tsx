import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { adminDb } from "@/lib/firebase-admin";

export const alt = "Book a time. See open slots and schedule instantly on SlotIt";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Colour constants matching the main OG image */
const CREAM = "#FFF7E6";
const GOLD = "#D9A04F";
const GOLD_DARK = "#B47A26";
const BLACK = "#1A1A1A";
const GRAY = "#6B6B6B";

/** Horizontal slot bars for the side panels */
function SlotBars({ align }: { align: "left" | "right" }) {
  const bars = [
    { w: 120, color: "#FFFFFF" },
    { w: 100, color: "#FFFFFF" },
    { w: 140, color: BLACK },
    { w: 90, color: "#FFFFFF" },
    { w: 110, color: "#FFFFFF" },
    { w: 130, color: BLACK },
    { w: 80, color: "#FFFFFF" },
    { w: 100, color: "#FFFFFF" },
  ];

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: align === "left" ? "flex-end" : "flex-start",
        gap: 14,
        width: 200,
        height: "100%",
        padding: "0 30px",
      }}
    >
      {bars.map((bar, i) => (
        <div
          key={i}
          style={{
            width: bar.w,
            height: 16,
            borderRadius: 8,
            backgroundColor: bar.color,
          }}
        />
      ))}
    </div>
  );
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default async function OgImage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  await connection(); // opt into dynamic rendering — Firestore Admin uses crypto.randomBytes
  const { username } = await params;

  // Look up user in Firestore (server-side via admin SDK)
  let displayName = username;
  let bio = "";
  let initials = "?";

  try {
    const slug = username.toLowerCase();

    // Try username
    let snap = await adminDb
      .collection("users")
      .where("username", "==", slug)
      .limit(1)
      .get();

    // Try brands
    if (snap.empty) {
      snap = await adminDb
        .collection("users")
        .where("brands", "array-contains", slug)
        .limit(1)
        .get();
    }

    // Try brandId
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
      initials = getInitials(displayName);
    }
  } catch {
    // Fall back to username
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: CREAM,
        }}
      >
        {/* Left gold panel */}
        <div
          style={{
            display: "flex",
            width: 200,
            height: "100%",
            backgroundColor: GOLD,
          }}
        >
          <SlotBars align="left" />
        </div>

        {/* Center content */}
        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "40px 60px",
            gap: 0,
          }}
        >
          {/* Avatar circle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 120,
              height: 120,
              borderRadius: 60,
              backgroundColor: "#E8D5A8",
              marginBottom: 32,
            }}
          >
            <span
              style={{
                fontSize: 48,
                fontWeight: 700,
                color: "#5C4A1E",
              }}
            >
              {initials}
            </span>
          </div>

          {/* Name */}
          <span
            style={{
              fontSize: 64,
              fontWeight: 700,
              color: BLACK,
              lineHeight: 1.1,
              textAlign: "center",
            }}
          >
            {displayName}
          </span>

          {/* Bio */}
          {bio && (
            <span
              style={{
                fontSize: 28,
                color: GRAY,
                marginTop: 12,
                textAlign: "center",
                maxWidth: 600,
              }}
            >
              {bio}
            </span>
          )}

          {/* CTA line */}
          <span
            style={{
              fontSize: 26,
              color: GOLD_DARK,
              marginTop: 28,
              fontWeight: 600,
            }}
          >
            Book the next open slot. Right now.
          </span>

          {/* SlotIt branding */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 24,
            }}
          >
            <span style={{ fontSize: 18, color: GRAY }}>Scheduled with</span>
            <span style={{ fontSize: 18, fontWeight: 700, color: BLACK }}>
              Slot
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: GOLD_DARK }}>
              It
            </span>
          </div>
        </div>

        {/* Right gold panel */}
        <div
          style={{
            display: "flex",
            width: 200,
            height: "100%",
            backgroundColor: GOLD,
          }}
        >
          <SlotBars align="right" />
        </div>
      </div>
    ),
    { ...size },
  );
}
