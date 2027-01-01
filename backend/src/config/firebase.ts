import fs from 'node:fs';
import path from 'node:path';
import admin from 'firebase-admin';
import { env } from './env.js';

let initialized = false;
let initError: string | null = null;
let firestoreConfigured = false;

const tryInitFirebaseAdmin = () => {
  if (initialized) return;

  try {
    if (admin.apps.length > 0) {
      initialized = true;
      return;
    }

    const commonConfig: admin.AppOptions = {
      projectId: env.FIREBASE_PROJECT_ID,
      storageBucket: env.FIREBASE_STORAGE_BUCKET,
    };

    // Priority 1: Inline service account JSON (ideal for cloud hosting env vars)
    if (env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as admin.ServiceAccount;
      admin.initializeApp({
        ...commonConfig,
        credential: admin.credential.cert(sa),
      });
      initialized = true;
      return;
    }

    // Priority 2: Explicit path to service account JSON
    if (env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()) {
      const resolved = path.resolve(process.cwd(), env.FIREBASE_SERVICE_ACCOUNT_PATH);
      if (fs.existsSync(resolved)) {
        const sa = JSON.parse(fs.readFileSync(resolved, 'utf8')) as admin.ServiceAccount;
        admin.initializeApp({
          ...commonConfig,
          credential: admin.credential.cert(sa),
        });
        initialized = true;
        return;
      }
      initError = `Service account file not found at ${resolved}. Add your Firebase Admin service account JSON or configure FIREBASE_SERVICE_ACCOUNT_JSON.`;
      return;
    }

    // Priority 3: Local Firebase Emulator Suite
    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      admin.initializeApp(commonConfig);
      initialized = true;
      return;
    }

    // Priority 4: GOOGLE_APPLICATION_CREDENTIALS / ADC
    if (env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(env.GOOGLE_APPLICATION_CREDENTIALS)) {
      admin.initializeApp({
        ...commonConfig,
        credential: admin.credential.applicationDefault(),
      });
      initialized = true;
      return;
    }

    initError =
      'Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH, FIREBASE_SERVICE_ACCOUNT_JSON, or GOOGLE_APPLICATION_CREDENTIALS in backend/.env.';
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Failed to initialize Firebase Admin SDK';
  }
};

tryInitFirebaseAdmin();

export const isFirebaseAdminReady = (): boolean => initialized && admin.apps.length > 0;
export const getFirebaseInitError = (): string | null => initError;

export const getAdminAuth = (): admin.auth.Auth => {
  if (!isFirebaseAdminReady()) {
    throw new Error(initError ?? 'Firebase Admin SDK is not initialized');
  }
  return admin.auth();
};

export const getDb = (): admin.firestore.Firestore => {
  if (!isFirebaseAdminReady()) {
    throw new Error(initError ?? 'Firebase Admin SDK is not initialized');
  }
  const db = admin.firestore();
  if (!firestoreConfigured) {
    db.settings({ ignoreUndefinedProperties: true });
    firestoreConfigured = true;
  }
  return db;
};

export const getBucket = () => {
  if (!isFirebaseAdminReady()) {
    throw new Error(initError ?? 'Firebase Admin SDK is not initialized');
  }
  return admin.storage().bucket();
};

export { admin };
