import crypto from 'node:crypto';
import type { UserProfile, UserRole } from '@tradebook/shared';
import { getAdminAuth, getDb } from '../config/firebase.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, verifyPassword } from './password.js';
import { COLLECTIONS, defaultUserSettings, getUserProfileByPhone } from './store.js';

export const createUserAccount = async (params: {
  phone: string;
  password: string;
  displayName: string;
  email?: string;
  role: UserRole;
  startingCapital?: number;
  workspaceId?: string;
  createdByUid?: string;
}): Promise<UserProfile> => {
  const existing = await getUserProfileByPhone(params.phone);
  if (existing) {
    throw new AppError(409, 'PHONE_EXISTS', 'An account with this mobile number already exists.');
  }

  const auth = getAdminAuth();
  const db = getDb();
  const now = new Date().toISOString();

  // Create Firebase Auth user without storing plain password in Firebase Auth
  // (email alias keeps Firebase Auth clean while phone+password stays custom-verified via bcrypt)
  const fbUser = await auth.createUser({
    displayName: params.displayName,
    ...(params.email ? { email: params.email } : {}),
  });

  await auth.setCustomUserClaims(fbUser.uid, { role: params.role });

  const workspaceId = params.workspaceId || fbUser.uid;
  const profile: UserProfile = {
    uid: fbUser.uid,
    phone: params.phone,
    displayName: params.displayName,
    ...(params.email ? { email: params.email } : {}),
    role: params.role,
    status: 'active',
    workspaceId,
    ...(params.createdByUid ? { createdByUid: params.createdByUid } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const passwordHash = await hashPassword(params.password);

  const batch = db.batch();
  batch.set(db.collection(COLLECTIONS.users).doc(fbUser.uid), profile);
  batch.set(db.collection(COLLECTIONS.authCredentials).doc(fbUser.uid), {
    userId: fbUser.uid,
    passwordHash,
    passwordUpdatedAt: now,
  });

  // Only initialize settings doc for workspace roots (sub-users share parent workspace settings)
  if (workspaceId === fbUser.uid) {
    const settings = defaultUserSettings(fbUser.uid);
    if (typeof params.startingCapital === 'number' && params.startingCapital >= 0) {
      settings.startingCapital = params.startingCapital;
    }
    batch.set(db.collection(COLLECTIONS.settings).doc(fbUser.uid), settings);
  }
  await batch.commit();

  return profile;
};

export const loginWithPhonePassword = async (
  phone: string,
  password: string,
): Promise<{ customToken: string; user: UserProfile }> => {
  const profile = await getUserProfileByPhone(phone);
  if (!profile) {
    // Generic error message prevents phone number enumeration
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile number or password.');
  }

  if (profile.status === 'disabled') {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been disabled.');
  }

  const credSnap = await getDb()
    .collection(COLLECTIONS.authCredentials)
    .doc(profile.uid)
    .get();
  if (!credSnap.exists) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile number or password.');
  }

  const { passwordHash } = credSnap.data() as { passwordHash: string };
  const valid = await verifyPassword(password, passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid mobile number or password.');
  }

  const auth = getAdminAuth();
  await auth.setCustomUserClaims(profile.uid, { role: profile.role });
  const customToken = await auth.createCustomToken(profile.uid, {
    role: profile.role,
  });

  const now = new Date().toISOString();
  await getDb().collection(COLLECTIONS.users).doc(profile.uid).update({
    lastLoginAt: now,
    updatedAt: now,
  });

  return {
    customToken,
    user: { ...profile, lastLoginAt: now, updatedAt: now },
  };
};

export const setUserPassword = async (uid: string, newPassword: string): Promise<void> => {
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(newPassword);
  await getDb().collection(COLLECTIONS.authCredentials).doc(uid).set(
    {
      userId: uid,
      passwordHash,
      passwordUpdatedAt: now,
    },
    { merge: true },
  );
  // Revoke all active refresh tokens on password change
  await getAdminAuth().revokeRefreshTokens(uid);
};

export const createPasswordResetToken = async (
  phone: string,
): Promise<{ token: string | null; found: boolean }> => {
  const profile = await getUserProfileByPhone(phone);
  if (!profile || profile.status === 'disabled') {
    return { token: null, found: false };
  }

  // Generate 6-digit numeric OTP-style code + store SHA-256 hash only
  const code = String(crypto.randomInt(100000, 999999));
  const tokenHash = crypto.createHash('sha256').update(code).digest('hex');
  const now = Date.now();
  const expiresAt = new Date(now + 15 * 60 * 1000).toISOString();

  await getDb().collection(COLLECTIONS.passwordResets).doc(profile.uid).set({
    userId: profile.uid,
    phone,
    tokenHash,
    expiresAt,
    used: false,
    attempts: 0,
    createdAt: new Date(now).toISOString(),
  });

  return { token: code, found: true };
};

export const verifyAndResetPassword = async (
  phone: string,
  code: string,
  newPassword: string,
): Promise<void> => {
  const profile = await getUserProfileByPhone(phone);
  if (!profile) {
    throw new AppError(400, 'INVALID_RESET_CODE', 'Invalid or expired reset code.');
  }

  const ref = getDb().collection(COLLECTIONS.passwordResets).doc(profile.uid);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AppError(400, 'INVALID_RESET_CODE', 'Invalid or expired reset code.');
  }

  const data = snap.data() as {
    tokenHash: string;
    expiresAt: string;
    used: boolean;
    attempts: number;
  };

  if (data.used || data.attempts >= 5 || new Date(data.expiresAt).getTime() < Date.now()) {
    throw new AppError(400, 'INVALID_RESET_CODE', 'Reset code has expired. Request a new one.');
  }

  const candidateHash = crypto.createHash('sha256').update(code.trim()).digest('hex');
  const matches = crypto.timingSafeEqual(
    Buffer.from(candidateHash, 'hex'),
    Buffer.from(data.tokenHash, 'hex'),
  );

  if (!matches) {
    await ref.update({ attempts: (data.attempts || 0) + 1 });
    throw new AppError(400, 'INVALID_RESET_CODE', 'Invalid reset code.');
  }

  await setUserPassword(profile.uid, newPassword);
  await ref.update({ used: true, usedAt: new Date().toISOString() });
};
