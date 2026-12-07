import { initializeApp, getApps, cert, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function getAdminApp() {
  if (getApps().length > 0) return getApps()[0];

  // In Firebase App Hosting, ADC (Application Default Credentials) is auto-configured
  // For local dev, set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_KEY
  const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

  if (serviceAccountKey) {
    const serviceAccount = JSON.parse(serviceAccountKey) as ServiceAccount;
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: "rabbito",
    });
  }

  // ADC fallback (works in Firebase App Hosting)
  // serviceAccountId tells the Admin SDK to sign custom tokens as the
  // rabbito project's Admin SDK SA (via IAM signBlob), so the resulting
  // tokens pass signInWithCustomToken against the rabbito API key.
  return initializeApp({
    projectId: "rabbito",
    serviceAccountId: "firebase-adminsdk-9e67i@rabbito.iam.gserviceaccount.com",
  });
}

const adminApp = getAdminApp();
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { adminApp, adminAuth, adminDb };
