import { auth } from "@/lib/firebase";

// Route through Next.js API proxies to avoid CORS
const BRAND_API = "/api/brand";
const GUEST_API = "/api/guest";

async function getToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error("Not authenticated");
  return user.getIdToken();
}

export interface BrandData {
  logo?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  objective?: string;
  slogan?: string;
  voice?: string;
  tone?: string;
  target?: string;
  website?: string;
  websiteUrl?: string;
  url?: string;
  signatureName?: string;
  signatureTitle?: string;
  bookingLink?: string;
  bookingText?: string;
  [key: string]: unknown;
}

export async function fetchBrandData(brandId: string): Promise<BrandData> {
  const token = await getToken();
  const res = await fetch(`${BRAND_API}?brandId=${encodeURIComponent(brandId)}`, {
    headers: { Authorization: token },
  });
  if (!res.ok) {
    console.error(`Brand API error ${res.status}`, await res.text().catch(() => ""));
    throw new Error(`Brand API error ${res.status}`);
  }
  const json = await res.json();
  return json.data ?? json;
}

export interface UserBlog {
  id: string;
  slug: string;
  displayName: string;
  logo?: string;
  role?: string;
}

export async function fetchUserBlogs(): Promise<UserBlog[]> {
  const token = await getToken();
  const res = await fetch(`${GUEST_API}/user/blogs`, {
    headers: { Authorization: token },
  });
  if (!res.ok) {
    throw new Error(`Guest API error ${res.status}`);
  }
  const json = await res.json();
  // API returns [...] directly or { data: [...] }
  return Array.isArray(json) ? json : (json.data ?? []);
}

export async function saveBrandData(
  data: { brandId: string } & Record<string, unknown>,
): Promise<void> {
  const token = await getToken();
  const res = await fetch(BRAND_API, {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    console.error(`Brand API save error ${res.status}`, await res.text().catch(() => ""));
    throw new Error(`Brand API save error ${res.status}`);
  }
}
