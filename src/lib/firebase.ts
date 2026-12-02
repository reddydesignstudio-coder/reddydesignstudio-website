import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore/lite'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

/** False until the Firebase values are added. The site then runs in preview mode with starter content. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)

let app: FirebaseApp | null = null
let db: Firestore | null = null

if (firebaseConfigured) {
  app = initializeApp(config)
  db = getFirestore(app)
  // Local testing only: talk to the Firebase emulators instead of the live database.
  if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1') connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

export function getDb(): Firestore | null {
  return db
}

export function getApp(): FirebaseApp | null {
  return app
}
