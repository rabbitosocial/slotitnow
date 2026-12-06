const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";

/** Load reCAPTCHA v3 script (idempotent) */
export function loadRecaptcha(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return resolve();
    if (!SITE_KEY) return resolve(); // Skip if no site key configured
    if (document.getElementById("recaptcha-v3")) return resolve();

    const script = document.createElement("script");
    script.id = "recaptcha-v3";
    script.src = `https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load reCAPTCHA"));
    document.head.appendChild(script);
  });
}

/** Get reCAPTCHA v3 token for a given action */
export async function getRecaptchaToken(action: string): Promise<string> {
  // Skip reCAPTCHA when no site key is configured (dev/early launch)
  if (!SITE_KEY) return "skip";

  await loadRecaptcha();
  return new Promise((resolve, reject) => {
    window.grecaptcha.ready(() => {
      window.grecaptcha
        .execute(SITE_KEY, { action })
        .then(resolve)
        .catch(reject);
    });
  });
}

/** Server-side: verify reCAPTCHA token */
export async function verifyRecaptchaToken(
  token: string,
  expectedAction: string
): Promise<{ success: boolean; score: number }> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    console.warn("RECAPTCHA_SECRET_KEY not set, skipping verification");
    return { success: true, score: 1 };
  }

  const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `secret=${encodeURIComponent(secret)}&response=${encodeURIComponent(token)}`,
  });

  const data = await res.json();

  return {
    success: data.success && data.action === expectedAction && data.score >= 0.5,
    score: data.score || 0,
  };
}

// Extend window for reCAPTCHA
declare global {
  interface Window {
    grecaptcha: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, opts: { action: string }) => Promise<string>;
    };
  }
}
