import { Router } from 'express';
import {
  changePasswordSchema,
  changePhoneSchema,
  forgotPasswordSchema,
  loginSchema,
  profileUpdateSchema,
  resetPasswordSchema,
  signupSchema,
} from '@tradebook/shared';
import { env, isProd } from '../config/env.js';
import { getAdminAuth, getDb } from '../config/firebase.js';
import { ensureFirebaseReady, requireAuth } from '../middleware/auth.js';
import { loginRateLimiter, resetRateLimiter, signupRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  createPasswordResetToken,
  createUserAccount,
  loginWithPhonePassword,
  setUserPassword,
  verifyAndResetPassword,
} from '../services/authService.js';
import { verifyPassword } from '../services/password.js';
import {
  COLLECTIONS,
  defaultUserSettings,
  getUserProfileByPhone,
} from '../services/store.js';
import { getPlatformConfig, logAuditEvent } from '../services/platformService.js';
import type { UserProfile } from '@tradebook/shared';

export const authRouter = Router();

authRouter.post(
  '/login',
  ensureFirebaseReady,
  loginRateLimiter,
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      const { phone, password } = req.body;
      const result = await loginWithPhonePassword(phone, password);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/signup',
  ensureFirebaseReady,
  signupRateLimiter,
  validateBody(signupSchema),
  async (req, res, next) => {
    try {
      const cfg = await getPlatformConfig();
      if (!cfg.allowPublicSignup) {
        throw new AppError(403, 'SIGNUP_DISABLED', 'Public sign-ups are currently paused by the administrator.');
      }
      if (cfg.maintenanceMode) {
        throw new AppError(503, 'MAINTENANCE', cfg.maintenanceMessage || 'Scheduled maintenance in progress.');
      }

      const { displayName, phone, email, password } = req.body;
      // Every self-registered user gets their own isolated workspace as workspace admin
      const user = await createUserAccount({
        displayName,
        phone,
        email: email || undefined,
        password,
        role: 'admin',
      });
      await logAuditEvent({
        action: 'USER_SIGNUP',
        actorUid: user.uid,
        actorName: user.displayName,
        targetUid: user.uid,
        targetLabel: user.displayName,
        details: `Self-registered via mobile (${user.phone})`,
      });
      const customToken = await getAdminAuth().createCustomToken(user.uid, {
        role: user.role,
      });
      res.status(201).json({ customToken, user });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/auth/google — syncs a Firebase Google Sign-In user into an isolated workspace
authRouter.post('/google', ensureFirebaseReady, async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Google authentication token is required.');
    }
    const idToken = header.slice('Bearer '.length).trim();
    const decoded = await getAdminAuth().verifyIdToken(idToken);

    const db = getDb();
    const userRef = db.collection(COLLECTIONS.users).doc(decoded.uid);
    const snap = await userRef.get();
    const now = new Date().toISOString();

    const cfg = await getPlatformConfig();
    if (!cfg.allowGoogleLogin && (!snap.exists || (snap.data() as UserProfile).role !== 'owner')) {
      throw new AppError(403, 'GOOGLE_LOGIN_DISABLED', 'Google sign-in is currently disabled by the administrator.');
    }

    if (snap.exists) {
      const existing = snap.data() as UserProfile;
      if (existing.status === 'disabled') {
        throw new AppError(
          403,
          'ACCOUNT_DISABLED',
          'Your account has been disabled. Contact the administrator.',
        );
      }
      await userRef.update({ lastLoginAt: now, updatedAt: now });
      res.json({
        user: { ...existing, uid: decoded.uid, lastLoginAt: now, updatedAt: now },
        isNewUser: false,
      });
      return;
    }

    // First-time Google user: create their own isolated workspace
    const email = decoded.email || '';
    const fallbackName = email ? email.split('@')[0] : 'Trader';
    const profile: UserProfile = {
      uid: decoded.uid,
      phone: decoded.phone_number || '',
      displayName: decoded.name || fallbackName,
      ...(email ? { email } : {}),
      ...(decoded.picture ? { avatarUrl: decoded.picture } : {}),
      role: 'admin',
      status: 'active',
      workspaceId: decoded.uid,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    await getAdminAuth().setCustomUserClaims(decoded.uid, { role: 'admin' });
    const batch = db.batch();
    batch.set(userRef, profile);
    batch.set(db.collection(COLLECTIONS.settings).doc(decoded.uid), defaultUserSettings(decoded.uid));
    await batch.commit();

    await logAuditEvent({
      action: 'GOOGLE_SIGNUP',
      actorUid: profile.uid,
      actorName: profile.displayName,
      targetUid: profile.uid,
      targetLabel: profile.displayName,
      details: `First-time Google Sign-In (${email})`,
    });

    res.status(201).json({ user: profile, isNewUser: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/forgot-password',
  ensureFirebaseReady,
  resetRateLimiter,
  validateBody(forgotPasswordSchema),
  async (req, res, next) => {
    try {
      const { phone } = req.body;
      const { token, found } = await createPasswordResetToken(phone);

      // Never leak reset codes in production responses
      if (found && token && !isProd) {
        console.info(`[DEV PASSWORD RESET] Code for ${phone}: ${token} (expires in 15 min)`);
      }

      res.json({
        message:
          'If an active account exists for this mobile number, a reset code has been generated. Configure an SMS/email gateway for automated delivery or contact the administrator.',
        ...(env.DEV_EXPOSE_RESET_CODE && !isProd && token ? { devResetCode: token } : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/reset-password',
  ensureFirebaseReady,
  resetRateLimiter,
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    try {
      const { phone, token, newPassword } = req.body;
      await verifyAndResetPassword(phone, token, newPassword);
      res.json({ message: 'Password updated successfully. Please sign in with your new password.' });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await getAdminAuth().revokeRefreshTokens(req.user!.uid);
    res.json({ message: 'Logged out and session tokens revoked.' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const snap = await getDb().collection(COLLECTIONS.users).doc(req.user!.uid).get();
    if (!snap.exists) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
    }
    res.json({ user: { uid: snap.id, ...snap.data() } });
  } catch (err) {
    next(err);
  }
});

authRouter.patch(
  '/profile',
  requireAuth,
  validateBody(profileUpdateSchema),
  async (req, res, next) => {
    try {
      const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (req.body.displayName !== undefined) updates.displayName = req.body.displayName;
      if (req.body.email !== undefined) updates.email = req.body.email;

      await getDb().collection(COLLECTIONS.users).doc(req.user!.uid).update(updates);
      const snap = await getDb().collection(COLLECTIONS.users).doc(req.user!.uid).get();
      res.json({ user: { uid: snap.id, ...snap.data() } });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const credSnap = await getDb()
        .collection(COLLECTIONS.authCredentials)
        .doc(req.user!.uid)
        .get();
      if (!credSnap.exists) {
        throw new AppError(400, 'INVALID_STATE', 'Credential record not found.');
      }
      const { passwordHash } = credSnap.data() as { passwordHash: string };
      const ok = await verifyPassword(currentPassword, passwordHash);
      if (!ok) {
        throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
      }

      await setUserPassword(req.user!.uid, newPassword);
      res.json({
        message: 'Password changed successfully. Please sign in again with your new password.',
        reauthRequired: true,
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/change-phone',
  requireAuth,
  validateBody(changePhoneSchema),
  async (req, res, next) => {
    try {
      const { currentPassword, newPhone } = req.body;
      const credSnap = await getDb()
        .collection(COLLECTIONS.authCredentials)
        .doc(req.user!.uid)
        .get();
      if (!credSnap.exists) {
        throw new AppError(400, 'INVALID_STATE', 'Credential record not found.');
      }
      const { passwordHash } = credSnap.data() as { passwordHash: string };
      const ok = await verifyPassword(currentPassword, passwordHash);
      if (!ok) {
        throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
      }

      const existing = await getUserProfileByPhone(newPhone);
      if (existing && existing.uid !== req.user!.uid) {
        throw new AppError(409, 'PHONE_EXISTS', 'That mobile number is already registered.');
      }

      const now = new Date().toISOString();
      await getDb().collection(COLLECTIONS.users).doc(req.user!.uid).update({
        phone: newPhone,
        updatedAt: now,
      });

      const snap = await getDb().collection(COLLECTIONS.users).doc(req.user!.uid).get();
      res.json({ user: { uid: snap.id, ...snap.data() }, message: 'Mobile number updated.' });
    } catch (err) {
      next(err);
    }
  },
);
