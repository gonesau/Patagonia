import { initializeApp } from "firebase/app";
import {
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
export const googleProvider = new GoogleAuthProvider();

const functionsRegion = import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION;

let storageInstance: FirebaseStorage | null = null;
let functionsInstance: Functions | null = null;

/** Storage is initialized on first upload/download, not at app boot. */
export function getFirebaseStorage(): FirebaseStorage {
  if (!storageInstance) {
    storageInstance = getStorage(app);
  }
  return storageInstance;
}

/** Cloud Functions client is initialized on first callable invocation. */
export function getFirebaseFunctions(): Functions {
  if (!functionsInstance) {
    functionsInstance = functionsRegion ? getFunctions(app, functionsRegion) : getFunctions(app);
  }
  return functionsInstance;
}

type AuthPersistenceStrategy = "session" | "memory" | "default";

export async function setupAuthPersistence(authInstance: Auth): Promise<AuthPersistenceStrategy> {
  try {
    await setPersistence(authInstance, browserSessionPersistence);
    return "session";
  } catch {
    try {
      await setPersistence(authInstance, inMemoryPersistence);
      return "memory";
    } catch {
      return "default";
    }
  }
}
