import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";

// Single Firebase project: rabbito-dev handles both Auth and Firestore.
// SlotIt data lives in rabbito-dev Firestore (collections won't conflict
// with CRM since they use different collection names).
const firebaseConfig = {
  apiKey: "AIzaSyCwe24PQVgaUcCWeBubqCwE1Q7-_ZYzO5g",
  authDomain: "rabbito-dev.firebaseapp.com",
  projectId: "rabbito-dev",
  storageBucket: "rabbito-dev.appspot.com",
  messagingSenderId: "861531944740",
  appId: "1:861531944740:web:467d8efbff67f51ecba5b1",
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

export { app, auth };
