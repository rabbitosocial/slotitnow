import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCpe7CQr9pinlaI5dA2_Z_c6ZKUXdkT0Ms",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "slotitnow.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "slotitnow",
  storageBucket: "slotitnow.firebasestorage.app",
  messagingSenderId: "246357088429",
  appId: "1:246357088429:web:3eecf446e0e9cce3e10e24",
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

export { app, auth };
