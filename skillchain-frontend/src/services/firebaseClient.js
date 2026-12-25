import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// Web SDK public config for Firebase project `sentinel-chain-sashi`
// (Firebase Web API keys are public client identifiers; security is enforced by Auth + firestore.rules)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCH-U6pY5vmB7zf4L8CQ0G6TBAy_jIG9FM',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'sentinel-chain-sashi.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'sentinel-chain-sashi',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'sentinel-chain-sashi.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '62198960484',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:62198960484:web:fd9a32fe285e9fef89aa71',
}

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
export const fbAuth = getAuth(firebaseApp)
export const fbDb = getFirestore(firebaseApp)

export function isFirebaseMode() {
  if (import.meta.env.VITE_USE_FIREBASE === 'true') return true
  if (import.meta.env.VITE_USE_FIREBASE === 'false') return false
  // Auto-enable Firebase Auth + Firestore on deployed web domains when no external FastAPI VITE_API_URL is configured
  if (!import.meta.env.VITE_API_URL && typeof window !== 'undefined') {
    const h = window.location.hostname
    if (h !== 'localhost' && h !== '127.0.0.1') return true
  }
  return false
}
