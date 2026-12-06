import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";

// Single Firebase project: rabbito (production) handles both Auth and Firestore.
// SlotIt data lives in rabbito Firestore (collections won't conflict
// with CRM since they use different collection names).
const firebaseConfig = {
  apiKey: "AIzaSyDkg2sgh5tS2kWw_rP5Hx4JOu6w0t9Ed3M",
  authDomain: "rabbito.firebaseapp.com",
  projectId: "rabbito",
  storageBucket: "rabbito.firebasestorage.app",
  messagingSenderId: "687531867017",
  appId: "1:687531867017:web:bcd6cc3534549170b67f58",
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

export { app, auth };
