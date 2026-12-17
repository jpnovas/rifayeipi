import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

let app: FirebaseApp | null = null
let db: Firestore | null = null
let auth: Auth | null = null

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null
  if (app) return app
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig as Record<string, string>)
    return app
  } catch (error) {
    console.error('No se pudo inicializar Firebase', error)
    return null
  }
}

export function getFirebaseAuth(): Auth | null {
  const a = getFirebaseApp()
  if (!a) return null
  if (auth) return auth
  try {
    auth = getAuth(a)
    return auth
  } catch (error) {
    console.error('No se pudo inicializar Firebase Auth', error)
    return null
  }
}

/**
 * Inicializa Firebase con caché local persistente: la app sigue operando sin
 * conexión (cancha, sede, celular) y sincroniza cuando vuelve la red.
 */
export function getFirebaseDb(): Firestore | null {
  const a = getFirebaseApp()
  if (!a) return null
  if (db) return db
  try {
    try {
      db = initializeFirestore(a, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      })
    } catch {
      db = getFirestore(a)
    }
    return db
  } catch (error) {
    console.error('No se pudo inicializar Firebase', error)
    return null
  }
}
