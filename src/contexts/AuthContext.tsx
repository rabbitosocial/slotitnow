"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc, Timestamp } from "firebase/firestore/lite";
import { auth } from "@/lib/firebase";
import { db } from "@/lib/firestore";
import type { UserProfile } from "@/lib/types";

interface AuthContextType {
  user: User | null;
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
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch user profile from Firestore
  async function fetchProfile(uid: string): Promise<UserProfile | null> {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return null;
    // Ensure uid is always set from the document ID
    return { ...snap.data(), uid: snap.id } as UserProfile;
  }

  // Listen to auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const p = await fetchProfile(firebaseUser.uid);
          setUser(firebaseUser);
          setProfile(p);
        } catch (err) {
          console.error("[Auth] Failed to fetch profile:", err);
          // Can't load profile — sign them out so they don't land in a broken dashboard
          await firebaseSignOut(auth);
          setUser(null);
          setProfile(null);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Sign up
  async function signUp(
    email: string,
    password: string,
    displayName: string,
    username: string,
    firstName?: string,
    lastName?: string
  ) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName });

    const now = Timestamp.now();
    const userProfile: UserProfile = {
      uid: cred.user.uid,
      email,
      firstName: firstName || displayName.split(" ")[0] || displayName,
      lastName: lastName || displayName.split(" ").slice(1).join(" ") || "",
      displayName,
      appName: "slotitnow.com",
      username: username.toLowerCase(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      plan: "free",
      brandId: `slotitnow-${cred.user.uid}`,
      onboardingComplete: false,
      createdAt: now,
      updatedAt: now,
    };

    // Create user doc
    await setDoc(doc(db, "users", cred.user.uid), userProfile);

    // Create default availability (Mon-Fri 9-5)
    const days = [1, 2, 3, 4, 5]; // Mon-Fri
    for (const dayOfWeek of days) {
      await setDoc(
        doc(db, "users", cred.user.uid, "availability", `day-${dayOfWeek}`),
        {
          id: `day-${dayOfWeek}`,
          dayOfWeek,
          startTime: "09:00",
          endTime: "17:00",
          enabled: true,
        }
      );
    }
    // Weekend disabled
    for (const dayOfWeek of [0, 6]) {
      await setDoc(
        doc(db, "users", cred.user.uid, "availability", `day-${dayOfWeek}`),
        {
          id: `day-${dayOfWeek}`,
          dayOfWeek,
          startTime: "09:00",
          endTime: "17:00",
          enabled: false,
        }
      );
    }

    // Create default meeting type
    await setDoc(
      doc(db, "users", cred.user.uid, "eventTypes", "default-30"),
      {
        id: "default-30",
        name: "30 Minute Meeting",
        slug: "30min",
        description: "A quick 30-minute meeting",
        duration: 30,
        bufferBefore: 0,
        bufferAfter: 15,
        color: "#E39C43",
        location: "google_meet" as const,
        maxBookingsPerDay: undefined,
        active: true,
        createdAt: now,
      }
    );

    setProfile(userProfile);
  }

  // Sign in
  async function signIn(email: string, password: string) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const p = await fetchProfile(cred.user.uid);
    setProfile(p);
  }

  // Sign out
  async function signOut() {
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  }

  // Refresh profile
  async function refreshProfile() {
    if (user) {
      const p = await fetchProfile(user.uid);
      setProfile(p);
    }
  }

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, signUp, signIn, signOut, refreshProfile }}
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
