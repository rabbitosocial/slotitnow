"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { UserProfile } from "@/lib/types";

interface AuthUser {
  uid: string;
  email: string;
  displayName?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    username: string,
    firstName?: string,
    lastName?: string
  ) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getToken: () => string | null;
}

const AuthContext = createContext<AuthContextType | null>(null);

function saveTokens(token: string, refreshToken: string) {
  localStorage.setItem("slotit-token", token);
  localStorage.setItem("slotit-refreshToken", refreshToken);
}

function clearTokens() {
  localStorage.removeItem("slotit-token");
  localStorage.removeItem("slotit-refreshToken");
  localStorage.removeItem("slotit-user");
}

function getSavedToken(): string | null {
  return localStorage.getItem("slotit-token");
}

function getSavedRefreshToken(): string | null {
  return localStorage.getItem("slotit-refreshToken");
}

async function refreshIdToken(): Promise<string | null> {
  const refreshToken = getSavedRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch("/api/auth?path=user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken, action: "refresh_token" }),
    });
    const data = await res.json();
    if (data.id_token) {
      saveTokens(data.id_token, data.refresh_token || refreshToken);
      return data.id_token;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchProfile(token: string): Promise<UserProfile | null> {
  try {
    const res = await fetch("/api/meetings/profile", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (data.profile || data) as UserProfile;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const getToken = useCallback((): string | null => {
    return getSavedToken();
  }, []);

  // Boot: check for existing token and validate it
  useEffect(() => {
    async function init() {
      const token = getSavedToken();
      if (!token) {
        setLoading(false);
        return;
      }

      // Validate token by fetching current user from auth API
      try {
        const res = await fetch("/api/auth?path=user", {
          headers: { Authorization: token },
        });
        const data = await res.json();

        if (res.ok && data.success !== false) {
          const users = data.users || [data];
          const u = users[0] || data;
          const authUser: AuthUser = {
            uid: u.localId || u.uid || "",
            email: u.email || "",
            displayName: u.displayName || "",
          };
          setUser(authUser);

          // Fetch profile from meetings API
          let p = await fetchProfile(token);
          if (!p || !p.uid) {
            p = await provisionDefaults(token, authUser.uid, authUser.email, authUser.displayName || "");
          }
          setProfile(p);
        } else {
          // Token expired, try refresh
          const newToken = await refreshIdToken();
          if (newToken) {
            const retryRes = await fetch("/api/auth?path=user", {
              headers: { Authorization: newToken },
            });
            const retryData = await retryRes.json();
            if (retryRes.ok && retryData.success !== false) {
              const users = retryData.users || [retryData];
              const u = users[0] || retryData;
              const refreshedUser = {
                uid: u.localId || u.uid || "",
                email: u.email || "",
                displayName: u.displayName || "",
              };
              setUser(refreshedUser);
              let p = await fetchProfile(newToken);
              if (!p || !p.uid) {
                p = await provisionDefaults(newToken, refreshedUser.uid, refreshedUser.email, refreshedUser.displayName || "");
              }
              setProfile(p);
            } else {
              clearTokens();
            }
          } else {
            clearTokens();
          }
        }
      } catch {
        clearTokens();
      }
      setLoading(false);
    }
    init();
  }, []);

  // Provision default profile + availability + meeting type for first-time users
  async function provisionDefaults(token: string, uid: string, email: string, displayName: string) {
    const now = new Date().toISOString();
    const username = email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");

    // Scan user's brands from CRM
    let userBrands: string[] = [];
    try {
      const blogsRes = await fetch("/api/guest/user/blogs", {
        headers: { Authorization: token },
      });
      if (blogsRes.ok) {
        const blogsData = await blogsRes.json();
        const blogs = Array.isArray(blogsData) ? blogsData : (blogsData.data ?? []);
        userBrands = blogs.map((b: { slug?: string; id?: string }) => b.slug || b.id).filter(Boolean);
      }
    } catch {
      // CRM unavailable — continue without brands
    }

    // Create profile
    const userProfile: UserProfile = {
      uid,
      email,
      firstName: displayName?.split(" ")[0] || email.split("@")[0],
      lastName: displayName?.split(" ").slice(1).join(" ") || "",
      displayName: displayName || email.split("@")[0],
      appName: "slotitnow.com",
      username,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      plan: "free",
      brandId: userBrands[0] || `slotitnow-${uid}`,
      brands: userBrands.length > 0 ? userBrands : undefined,
      onboardingComplete: false,
      createdAt: now as unknown as import("@/lib/types").Timestamp,
      updatedAt: now as unknown as import("@/lib/types").Timestamp,
    };

    await fetch("/api/meetings/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(userProfile),
    });

    // Create default availability (Mon-Fri 9-5) — single PUT replaces all rules
    const rules = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      id: `day-${dayOfWeek}`,
      dayOfWeek,
      startTime: "09:00",
      endTime: "17:00",
      enabled: dayOfWeek >= 1 && dayOfWeek <= 5,
    }));
    await fetch("/api/meetings/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rules }),
    });

    // Create default 30-min meeting type
    await fetch("/api/meetings/event-types", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: "30 Minute Meeting",
        slug: "30min",
        description: "A quick 30-minute meeting",
        duration: 30,
        bufferBefore: 0,
        bufferAfter: 15,
        color: "#E39C43",
        location: "google_meet",
        active: true,
      }),
    });

    return userProfile;
  }

  // Sign in
  async function signIn(email: string, password: string) {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const data = await res.json();

    if (!res.ok || !data.idToken) {
      throw new Error(data.message || "Authentication failed");
    }

    saveTokens(data.idToken, data.refreshToken);

    const authUser: AuthUser = {
      uid: data.localId || "",
      email: data.email || email,
      displayName: data.displayName || "",
    };
    setUser(authUser);

    let p = await fetchProfile(data.idToken);
    // Auto-provision profile + defaults for users who exist in auth but not in meetings
    if (!p || !p.uid) {
      p = await provisionDefaults(data.idToken, authUser.uid, authUser.email, authUser.displayName || "");
    }
    setProfile(p);
  }

  // Sign up — creates Firebase Auth user via auth API, then creates profile via meetings API
  async function signUp(
    email: string,
    password: string,
    displayName: string,
    username: string,
    firstName?: string,
    lastName?: string
  ) {
    // For now, sign up goes through Firebase Auth REST API (create user)
    // The auth service will need a signup endpoint. For SlotIt we'll use
    // the Firebase Identity Toolkit directly via our proxy.
    const createRes = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, displayName, username, firstName, lastName }),
    });
    const createData = await createRes.json();

    if (!createRes.ok || !createData.idToken) {
      throw new Error(createData.message || "Failed to create account");
    }

    saveTokens(createData.idToken, createData.refreshToken);

    const authUser: AuthUser = {
      uid: createData.localId || "",
      email,
      displayName,
    };
    setUser(authUser);

    // Scan user's brands from CRM (guest API)
    let userBrands: string[] = [];
    try {
      const blogsRes = await fetch("/api/guest/user/blogs", {
        headers: { Authorization: createData.idToken },
      });
      if (blogsRes.ok) {
        const blogsData = await blogsRes.json();
        const blogs = Array.isArray(blogsData) ? blogsData : (blogsData.data ?? []);
        userBrands = blogs.map((b: { slug?: string; id?: string }) => b.slug || b.id).filter(Boolean);
      }
    } catch {
      // CRM unavailable — continue without brands
    }

    // Create profile via meetings API
    const now = new Date().toISOString() as unknown as import("@/lib/types").Timestamp;
    const userProfile: UserProfile = {
      uid: createData.localId,
      email,
      firstName: firstName || displayName.split(" ")[0] || displayName,
      lastName: lastName || displayName.split(" ").slice(1).join(" ") || "",
      displayName,
      appName: "slotitnow.com",
      username: username.toLowerCase(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      plan: "free",
      brandId: userBrands[0] || `slotitnow-${createData.localId}`,
      brands: userBrands.length > 0 ? userBrands : undefined,
      onboardingComplete: false,
      createdAt: now,
      updatedAt: now,
    };

    await fetch("/api/meetings/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createData.idToken}`,
      },
      body: JSON.stringify(userProfile),
    });

    // Create default availability (Mon-Fri 9-5) — single PUT replaces all rules
    const availRules = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      id: `day-${dayOfWeek}`,
      dayOfWeek,
      startTime: "09:00",
      endTime: "17:00",
      enabled: dayOfWeek >= 1 && dayOfWeek <= 5,
    }));
    await fetch("/api/meetings/availability", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createData.idToken}`,
      },
      body: JSON.stringify({ rules: availRules }),
    });

    // Create default meeting type
    await fetch("/api/meetings/event-types", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createData.idToken}`,
      },
      body: JSON.stringify({
        name: "30 Minute Meeting",
        slug: "30min",
        description: "A quick 30-minute meeting",
        duration: 30,
        bufferBefore: 0,
        bufferAfter: 15,
        color: "#E39C43",
        location: "google_meet",
        active: true,
      }),
    });

    // Reserve username
    await fetch("/api/meetings/username", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${createData.idToken}`,
      },
      body: JSON.stringify({ slug: username.toLowerCase() }),
    });

    setProfile(userProfile);
  }

  // Sign out
  async function signOut() {
    clearTokens();
    setUser(null);
    setProfile(null);
  }

  // Refresh profile
  async function refreshProfile() {
    const token = getSavedToken();
    if (!token) return;
    const p = await fetchProfile(token);
    setProfile(p);
  }

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, signUp, signIn, signOut, refreshProfile, getToken }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
