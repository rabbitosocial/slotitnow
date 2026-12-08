import { initializeApp, getApps, getApp, cert, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/**
 * Two Admin SDK instances:
 * - "auth" app → projectId: "slotitnow" (Firebase Auth lives here)
 * - "db" app   → projectId: "rabbito"   (Firestore data lives here)
 */

function getCredentialOptions() {
  const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (serviceAccountKey) {
    return { credential: cert(JSON.parse(serviceAccountKey) as ServiceAccount) };
  }
  return {};
}

function getAuthApp() {
  try {
    return getApp("auth");
  } catch {
    return initializeApp(
      { ...getCredentialOptions(), projectId: "slotitnow" },
      "auth"
    );
  }
}

function getDbApp() {
  try {
    return getApp("db");
  } catch {
    return initializeApp(
      { ...getCredentialOptions(), projectId: "rabbito" },
      "db"
    );
  }
}

// Keep a default app for backward compat if anything imports adminApp
function getDefaultApp() {
  if (getApps().length > 0) {
    const def = getApps().find((a) => a.name === "[DEFAULT]");
    if (def) return def;
  }
  try {
    return getApp();
  } catch {
    return initializeApp({ ...getCredentialOptions(), projectId: "rabbito" });
  }
}

const adminApp = getDefaultApp();
const adminAuth = getAuth(getAuthApp());    // verifies slotitnow tokens
const adminDb = getFirestore(getDbApp());   // reads/writes rabbito Firestore

export { adminApp, adminAuth, adminDb };
