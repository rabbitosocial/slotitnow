import { getFirestore, type Firestore } from "firebase/firestore/lite";
import { app } from "./firebase";

let _db: Firestore | null = null;

function getDb(): Firestore {
  if (!_db) {
    _db = getFirestore(app);
  }
  return _db;
}

// Proxy that lazily initialises the Firestore instance on first property access.
// This avoids the "Service firestore/lite is not available" error that occurs
// when the Firebase SDK's internal service registration hasn't completed at
// module-evaluation time during Next.js static prerendering.
const db: Firestore = new Proxy({} as Firestore, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { db };
