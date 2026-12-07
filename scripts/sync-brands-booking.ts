/**
 * Sync all brands for booking readiness.
 * 
 * For each brand in the `brands` collection:
 * 1. Check if the /public endpoint can resolve the brand slug to a user
 * 2. If the resolved user is missing eventTypes or availability, copy from the parent account
 * 3. If no user doc found by username match, check if brand owner (via brands array/brandId) has data
 * 4. Provision defaults if nothing exists anywhere
 */

import { initializeApp, cert, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Initialize Firebase Admin
const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
if (!serviceAccountKey) {
  console.error("FIREBASE_SERVICE_ACCOUNT_KEY env var required");
  process.exit(1);
}

const app = initializeApp({
  credential: cert(JSON.parse(serviceAccountKey) as ServiceAccount),
  projectId: "rabbito",
});
const db = getFirestore(app);

// Default event types
const DEFAULT_EVENT_TYPES = [
  {
    name: "Quick Chat",
    slug: "quick-chat",
    duration: 15,
    color: "#F59E0B",
    description: "A quick 15-minute conversation",
    enabled: true,
  },
  {
    name: "Meeting",
    slug: "meeting",
    duration: 30,
    color: "#3B82F6",
    description: "A 30-minute meeting",
    enabled: true,
  },
];

// Default availability (Mon-Fri 9-5)
const DEFAULT_AVAILABILITY = [
  { id: "monday",    day: "monday",    enabled: true,  startTime: "09:00", endTime: "17:00" },
  { id: "tuesday",   day: "tuesday",   enabled: true,  startTime: "09:00", endTime: "17:00" },
  { id: "wednesday", day: "wednesday", enabled: true,  startTime: "09:00", endTime: "17:00" },
  { id: "thursday",  day: "thursday",  enabled: true,  startTime: "09:00", endTime: "17:00" },
  { id: "friday",    day: "friday",    enabled: true,  startTime: "09:00", endTime: "17:00" },
  { id: "saturday",  day: "saturday",  enabled: false, startTime: "09:00", endTime: "17:00" },
  { id: "sunday",    day: "sunday",    enabled: false, startTime: "09:00", endTime: "17:00" },
];

interface BrandData {
  brandId: string;
  name?: string;
  logo?: string;
  userId?: string;
  [key: string]: any;
}

interface UserData {
  uid: string;
  username?: string;
  displayName?: string;
  firstName?: string;
  brands?: string[];
  brandId?: string;
  [key: string]: any;
}

async function getSubcollectionDocs(userDocId: string, subcollection: string) {
  const snap = await db.collection(`users/${userDocId}/eventTypes`).get();
  if (subcollection === "eventTypes") {
    const snap = await db.collection(`users/${userDocId}/eventTypes`).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } else {
    const snap = await db.collection(`users/${userDocId}/availability`).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
}

async function findUserBySlug(slug: string): Promise<{ docId: string; data: any; method: string } | null> {
  // Try username first
  let snap = await db.collection("users").where("username", "==", slug).get();
  if (!snap.empty) return { docId: snap.docs[0].id, data: snap.docs[0].data(), method: "username" };

  // Try brands array
  snap = await db.collection("users").where("brands", "array-contains", slug).get();
  if (!snap.empty) return { docId: snap.docs[0].id, data: snap.docs[0].data(), method: "brands-array" };

  // Try brandId
  snap = await db.collection("users").where("brandId", "==", slug).get();
  if (!snap.empty) return { docId: snap.docs[0].id, data: snap.docs[0].data(), method: "brandId" };

  return null;
}

async function copySubcollections(sourceDocId: string, targetDocId: string) {
  const batch = db.batch();
  let copied = { eventTypes: 0, availability: 0 };

  // Copy eventTypes
  const etSnap = await db.collection(`users/${sourceDocId}/eventTypes`).get();
  for (const doc of etSnap.docs) {
    const ref = db.doc(`users/${targetDocId}/eventTypes/${doc.id}`);
    batch.set(ref, doc.data());
    copied.eventTypes++;
  }

  // Copy availability
  const avSnap = await db.collection(`users/${sourceDocId}/availability`).get();
  for (const doc of avSnap.docs) {
    const ref = db.doc(`users/${targetDocId}/availability/${doc.id}`);
    batch.set(ref, doc.data());
    copied.availability++;
  }

  if (copied.eventTypes > 0 || copied.availability > 0) {
    await batch.commit();
  }
  return copied;
}

async function provisionDefaults(userDocId: string) {
  const batch = db.batch();

  for (const et of DEFAULT_EVENT_TYPES) {
    const ref = db.collection(`users/${userDocId}/eventTypes`).doc();
    batch.set(ref, { ...et, createdAt: new Date() });
  }

  for (const av of DEFAULT_AVAILABILITY) {
    const ref = db.doc(`users/${userDocId}/availability/${av.id}`);
    batch.set(ref, av);
  }

  await batch.commit();
}

async function main() {
  console.log("🔄 Starting brand booking sync...\n");

  // 1. Get all brands
  const brandsSnap = await db.collection("brands").get();
  console.log(`Found ${brandsSnap.size} brands\n`);

  const results: { brand: string; status: string; details: string }[] = [];

  for (const brandDoc of brandsSnap.docs) {
    const brandId = brandDoc.id;
    const brandData = brandDoc.data() as BrandData;
    const brandName = brandData.name || brandId;
    
    console.log(`━━━ Processing brand: ${brandId} (${brandName}) ━━━`);

    // 2. Find user associated with this brand slug
    const user = await findUserBySlug(brandId);
    
    if (!user) {
      // No user found for this brand at all
      // Check if brand has a userId field
      if (brandData.userId) {
        const parentDoc = await db.doc(`users/${brandData.userId}`).get();
        if (parentDoc.exists) {
          console.log(`  → Brand has userId field: ${brandData.userId}`);
          // Check if parent has booking data
          const parentET = await db.collection(`users/${brandData.userId}/eventTypes`).get();
          const parentAV = await db.collection(`users/${brandData.userId}/availability`).get();
          
          if (parentET.empty && parentAV.empty) {
            console.log(`  → Parent also has no booking data, provisioning defaults for parent`);
            await provisionDefaults(brandData.userId);
            results.push({ brand: brandId, status: "✅ PROVISIONED", details: `Defaults added to parent user ${brandData.userId}` });
          } else {
            console.log(`  → Parent has eventTypes: ${parentET.size}, availability: ${parentAV.size}`);
            results.push({ brand: brandId, status: "✅ READY (via parent)", details: `Parent ${brandData.userId} has ${parentET.size} eventTypes, ${parentAV.size} availability rules` });
          }
        } else {
          console.log(`  ⚠️  Brand userId ${brandData.userId} not found in users collection`);
          results.push({ brand: brandId, status: "⚠️ NO USER", details: `userId ${brandData.userId} doesn't exist` });
        }
      } else {
        // Find the owner: look for any user with this brand in their brands array
        const ownerSnap = await db.collection("users").where("brands", "array-contains", brandId).get();
        if (!ownerSnap.empty) {
          const ownerId = ownerSnap.docs[0].id;
          const ownerData = ownerSnap.docs[0].data();
          console.log(`  → Found owner via brands array: ${ownerId} (${ownerData.displayName || ownerData.username || ownerId})`);
          
          const ownerET = await db.collection(`users/${ownerId}/eventTypes`).get();
          const ownerAV = await db.collection(`users/${ownerId}/availability`).get();
          
          if (ownerET.empty && ownerAV.empty) {
            console.log(`  → Owner has no booking data, provisioning defaults`);
            await provisionDefaults(ownerId);
            results.push({ brand: brandId, status: "✅ PROVISIONED", details: `Defaults added to owner ${ownerId}` });
          } else {
            console.log(`  → Owner has eventTypes: ${ownerET.size}, availability: ${ownerAV.size}`);
            results.push({ brand: brandId, status: "✅ READY (via owner)", details: `Owner ${ownerId} has ${ownerET.size} eventTypes, ${ownerAV.size} availability` });
          }
        } else {
          console.log(`  ❌ No user found for brand ${brandId} at all (no username, no brands array, no brandId, no userId)`);
          results.push({ brand: brandId, status: "❌ ORPHANED", details: "No user association found" });
        }
      }
      continue;
    }

    console.log(`  → Found user: ${user.docId} (method: ${user.method}, name: ${user.data.displayName || user.data.username || "?"})`);

    // 3. Check if this user has eventTypes and availability
    const etSnap = await db.collection(`users/${user.docId}/eventTypes`).get();
    const avSnap = await db.collection(`users/${user.docId}/availability`).get();

    console.log(`  → eventTypes: ${etSnap.size}, availability: ${avSnap.size}`);

    if (etSnap.size > 0 && avSnap.size > 0) {
      console.log(`  ✅ Already has booking data`);
      results.push({ brand: brandId, status: "✅ READY", details: `${etSnap.size} eventTypes, ${avSnap.size} availability rules` });
      continue;
    }

    // 4. Missing data — try to find the parent account to copy from
    // If found by username, the parent might be a different doc with this brand in brands array
    let parentDocId: string | null = null;

    if (user.method === "username") {
      // Look for a user with this in their brands array (the parent/owner)
      const parentSnap = await db.collection("users").where("brands", "array-contains", brandId).get();
      if (!parentSnap.empty && parentSnap.docs[0].id !== user.docId) {
        parentDocId = parentSnap.docs[0].id;
        console.log(`  → Found parent account: ${parentDocId}`);
      }
    }

    // Also check if there's a richer user doc for the same person
    // (e.g., users/media is sparse but users/O7isnC5AFzSDx41hRuYNqJ3TECX2 is the full CRM profile)
    if (!parentDocId && user.data.uid && user.data.uid !== user.docId) {
      const altDoc = await db.doc(`users/${user.data.uid}`).get();
      if (altDoc.exists) {
        parentDocId = user.data.uid;
        console.log(`  → Found alt account via uid field: ${parentDocId}`);
      }
    }

    if (parentDocId) {
      // Check if parent has booking data
      const parentET = await db.collection(`users/${parentDocId}/eventTypes`).get();
      const parentAV = await db.collection(`users/${parentDocId}/availability`).get();

      if (parentET.size > 0 || parentAV.size > 0) {
        console.log(`  → Copying from parent: ${parentET.size} eventTypes, ${parentAV.size} availability`);
        const copied = await copySubcollections(parentDocId, user.docId);
        results.push({ brand: brandId, status: "✅ SYNCED", details: `Copied ${copied.eventTypes} eventTypes, ${copied.availability} availability from parent ${parentDocId}` });
        continue;
      } else {
        console.log(`  → Parent also has no booking data`);
      }
    }

    // 5. No parent data found — provision defaults
    console.log(`  → Provisioning default eventTypes and availability`);
    await provisionDefaults(user.docId);
    results.push({ brand: brandId, status: "✅ PROVISIONED", details: `Default eventTypes + availability added to ${user.docId}` });
  }

  // Summary
  console.log("\n\n════════════════════════════════════════════");
  console.log("            SYNC RESULTS SUMMARY            ");
  console.log("════════════════════════════════════════════\n");

  for (const r of results) {
    console.log(`${r.status}  ${r.brand.padEnd(25)} ${r.details}`);
  }

  const ready = results.filter(r => r.status.includes("READY") || r.status.includes("SYNCED") || r.status.includes("PROVISIONED")).length;
  const orphaned = results.filter(r => r.status.includes("ORPHANED") || r.status.includes("NO USER")).length;
  console.log(`\n✅ ${ready} brands ready for booking`);
  if (orphaned > 0) console.log(`⚠️  ${orphaned} brands have no user association`);
  
  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
