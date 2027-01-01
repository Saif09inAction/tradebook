import { Router } from 'express';
import {
  createUserSchema,
  updateUserAdminSchema,
  type UserProfile,
} from '@tradebook/shared';
import { getAdminAuth, getDb } from '../config/firebase.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { createUserAccount, setUserPassword } from '../services/authService.js';
import { COLLECTIONS } from '../services/store.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRoles('owner', 'admin'));

// GET /api/admin/users
adminRouter.get('/users', async (_req, res, next) => {
  try {
    const snap = await getDb().collection(COLLECTIONS.users).get();
    const users = snap.docs
      .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users
adminRouter.post(
  '/users',
  validateBody(createUserSchema),
  async (req, res, next) => {
    try {
      // Only Owner can create another Owner or Admin
      if (
        (req.body.role === 'owner' || req.body.role === 'admin') &&
        req.user!.role !== 'owner'
      ) {
        throw new AppError(403, 'FORBIDDEN', 'Only the Owner can assign Admin or Owner roles.');
      }

      const user = await createUserAccount({
        phone: req.body.phone,
        password: req.body.password,
        displayName: req.body.displayName,
        email: req.body.email || undefined,
        role: req.body.role,
      });
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  },
);

// PATCH /api/admin/users/:uid
adminRouter.patch(
  '/users/:uid',
  validateBody(updateUserAdminSchema),
  async (req, res, next) => {
    try {
      const targetUid = req.params.uid;
      const ref = getDb().collection(COLLECTIONS.users).doc(targetUid);
      const snap = await ref.get();
      if (!snap.exists) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      const existing = snap.data() as UserProfile;

      if (existing.role === 'owner' && req.user!.role !== 'owner') {
        throw new AppError(403, 'FORBIDDEN', 'Only an Owner can modify another Owner account.');
      }
      if (
        (req.body.role === 'owner' || req.body.role === 'admin') &&
        req.user!.role !== 'owner'
      ) {
        throw new AppError(403, 'FORBIDDEN', 'Only the Owner can assign Admin or Owner roles.');
      }
      if (targetUid === req.user!.uid && req.body.status === 'disabled') {
        throw new AppError(400, 'INVALID_ACTION', 'You cannot disable your own account.');
      }

      const updates: Partial<UserProfile> = {
        updatedAt: new Date().toISOString(),
      };
      if (req.body.displayName !== undefined) updates.displayName = req.body.displayName;
      if (req.body.email !== undefined) updates.email = req.body.email;
      if (req.body.role !== undefined) updates.role = req.body.role;
      if (req.body.status !== undefined) updates.status = req.body.status;

      await ref.update(updates);

      if (req.body.role !== undefined) {
        await getAdminAuth().setCustomUserClaims(targetUid, { role: req.body.role });
      }
      if (req.body.status === 'disabled') {
        await getAdminAuth().revokeRefreshTokens(targetUid);
      }
      if (req.body.newPassword) {
        await setUserPassword(targetUid, req.body.newPassword);
      }

      const updatedSnap = await ref.get();
      res.json({ user: { uid: updatedSnap.id, ...updatedSnap.data() } });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/admin/users/:uid
adminRouter.delete('/users/:uid', requireRoles('owner'), async (req, res, next) => {
  try {
    const targetUid = req.params.uid;
    if (targetUid === req.user!.uid) {
      throw new AppError(400, 'INVALID_ACTION', 'You cannot delete your own Owner account.');
    }

    const db = getDb();
    const userRef = db.collection(COLLECTIONS.users).doc(targetUid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const batch = db.batch();
    batch.delete(userRef);
    batch.delete(db.collection(COLLECTIONS.authCredentials).doc(targetUid));
    batch.delete(db.collection(COLLECTIONS.settings).doc(targetUid));
    batch.delete(db.collection(COLLECTIONS.passwordResets).doc(targetUid));
    await batch.commit();

    try {
      await getAdminAuth().deleteUser(targetUid);
    } catch {
      // User may already have been removed from Firebase Auth
    }

    res.json({ message: 'User account deleted.', uid: targetUid });
  } catch (err) {
    next(err);
  }
});
