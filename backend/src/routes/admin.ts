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

// Safe public-to-admin metadata serializer (never exposes password hashes or trading data)
const sanitizeUserMeta = (doc: FirebaseFirestore.DocumentSnapshot): UserProfile => {
  const data = doc.data() as Omit<UserProfile, 'uid'>;
  return {
    uid: doc.id,
    phone: data.phone,
    displayName: data.displayName,
    ...(data.email ? { email: data.email } : {}),
    role: data.role,
    status: data.status,
    workspaceId: data.workspaceId || doc.id,
    ...(data.createdByUid ? { createdByUid: data.createdByUid } : {}),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    ...(data.lastLoginAt ? { lastLoginAt: data.lastLoginAt } : {}),
  };
};

// GET /api/admin/users — strictly scoped to caller's own workspace
adminRouter.get('/users', async (req, res, next) => {
  try {
    const snap = await getDb().collection(COLLECTIONS.users).get();
    const myWorkspace = req.user!.workspaceId;

    const users = snap.docs
      .map(sanitizeUserMeta)
      .filter((u) => (u.workspaceId || u.uid) === myWorkspace)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/master/overview — OWNER ONLY: all accounts & sub-users metadata (ZERO private trading data)
adminRouter.get('/master/overview', requireRoles('owner'), async (_req, res, next) => {
  try {
    const snap = await getDb().collection(COLLECTIONS.users).get();
    const allUsers = snap.docs
      .map(sanitizeUserMeta)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    // Group into workspace roots + their nested sub-users
    const workspaceMap = new Map<
      string,
      {
        workspaceId: string;
        owner: UserProfile | null;
        subUsers: UserProfile[];
      }
    >();

    for (const u of allUsers) {
      const wsId = u.workspaceId || u.uid;
      const entry = workspaceMap.get(wsId) ?? {
        workspaceId: wsId,
        owner: null,
        subUsers: [],
      };
      if (u.uid === wsId) {
        entry.owner = u;
      } else {
        entry.subUsers.push(u);
      }
      workspaceMap.set(wsId, entry);
    }

    const workspaces = Array.from(workspaceMap.values()).sort((a, b) => {
      // Put platform owner workspace first
      if (a.owner?.role === 'owner') return -1;
      if (b.owner?.role === 'owner') return 1;
      return (b.owner?.createdAt ?? '').localeCompare(a.owner?.createdAt ?? '');
    });

    const stats = {
      totalUsers: allUsers.length,
      totalWorkspaces: workspaces.length,
      totalSubUsers: allUsers.filter((u) => (u.workspaceId || u.uid) !== u.uid).length,
      activeUsers: allUsers.filter((u) => u.status === 'active').length,
      disabledUsers: allUsers.filter((u) => u.status === 'disabled').length,
    };

    res.json({ stats, workspaces, users: allUsers });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users — creates a sub-user inside caller's workspace (or chosen workspace for Owner)
adminRouter.post(
  '/users',
  validateBody(createUserSchema),
  async (req, res, next) => {
    try {
      // Nobody can create another Owner via API
      if (req.body.role === 'owner') {
        throw new AppError(403, 'FORBIDDEN', 'Owner accounts cannot be created here.');
      }

      const targetWorkspaceId =
        req.user!.role === 'owner' && typeof req.body.workspaceId === 'string' && req.body.workspaceId.trim()
          ? req.body.workspaceId.trim()
          : req.user!.workspaceId;

      const user = await createUserAccount({
        phone: req.body.phone,
        password: req.body.password,
        displayName: req.body.displayName,
        email: req.body.email || undefined,
        role: req.body.role,
        workspaceId: targetWorkspaceId,
        createdByUid: req.user!.uid,
      });
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  },
);

// PATCH /api/admin/users/:uid — edit name, email, role, status, or reset password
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
      const existing = sanitizeUserMeta(snap);
      const isOwner = req.user!.role === 'owner';

      // Non-owner admins can ONLY edit users inside their own workspace
      if (!isOwner && (existing.workspaceId || existing.uid) !== req.user!.workspaceId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only manage users in your own workspace.');
      }

      // Platform Owner account is protected from modification by non-owners
      if (existing.role === 'owner' && !isOwner) {
        throw new AppError(403, 'OWNER_PROTECTED', 'The Owner account cannot be edited or modified.');
      }

      if (req.body.role === 'owner' && !isOwner) {
        throw new AppError(403, 'FORBIDDEN', 'Only the Owner can hold the Owner role.');
      }

      if (targetUid === req.user!.uid && req.body.status === 'disabled') {
        throw new AppError(400, 'INVALID_ACTION', 'You cannot disable your own account.');
      }

      const updates: Partial<UserProfile> = {
        updatedAt: new Date().toISOString(),
      };
      if (req.body.displayName !== undefined) updates.displayName = req.body.displayName;
      if (req.body.email !== undefined) updates.email = req.body.email;
      if (req.body.role !== undefined && existing.role !== 'owner') updates.role = req.body.role;
      if (req.body.status !== undefined) updates.status = req.body.status;

      await ref.update(updates);

      if (req.body.role !== undefined && existing.role !== 'owner') {
        await getAdminAuth().setCustomUserClaims(targetUid, { role: req.body.role });
      }
      if (req.body.status === 'disabled') {
        await getAdminAuth().revokeRefreshTokens(targetUid);
      }
      if (req.body.newPassword) {
        await setUserPassword(targetUid, req.body.newPassword);
      }

      const updatedSnap = await ref.get();
      res.json({ user: sanitizeUserMeta(updatedSnap) });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/admin/users/:uid — owner can delete any non-owner; admin can delete sub-users in their workspace
adminRouter.delete('/users/:uid', async (req, res, next) => {
  try {
    const targetUid = req.params.uid;
    const isOwner = req.user!.role === 'owner';

    if (targetUid === req.user!.uid) {
      throw new AppError(400, 'INVALID_ACTION', 'You cannot delete your own account.');
    }

    const db = getDb();
    const userRef = db.collection(COLLECTIONS.users).doc(targetUid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const existing = sanitizeUserMeta(snap);

    // Nobody can delete the platform Owner account
    if (existing.role === 'owner') {
      throw new AppError(403, 'OWNER_PROTECTED', 'The Owner account is protected and cannot be deleted.');
    }

    // Non-owner admins can only delete non-owner sub-users inside their own workspace
    if (!isOwner && (existing.workspaceId || existing.uid) !== req.user!.workspaceId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only delete users in your own workspace.');
    }

    const batch = db.batch();
    batch.delete(userRef);
    batch.delete(db.collection(COLLECTIONS.authCredentials).doc(targetUid));
    batch.delete(db.collection(COLLECTIONS.passwordResets).doc(targetUid));
    // Only delete settings doc if it belongs to this workspace root
    if ((existing.workspaceId || existing.uid) === targetUid) {
      batch.delete(db.collection(COLLECTIONS.settings).doc(targetUid));
    }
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
