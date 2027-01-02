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
import { COLLECTIONS, getUserProfileByPhone } from '../services/store.js';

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
      const { displayName, phone, email, password } = req.body;
      // Every self-registered user gets their own isolated workspace as workspace admin
      const user = await createUserAccount({
        displayName,
        phone,
        email: email || undefined,
        password,
        role: 'admin',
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
