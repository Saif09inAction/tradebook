import { Router } from 'express';
import { z } from 'zod';
import {
  createUserSchema,
  updateUserAdminSchema,
  type UserProfile,
} from '@tradebook/shared';
import { getAdminAuth, getBucket, getDb } from '../config/firebase.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { createUserAccount, setUserPassword } from '../services/authService.js';
import { COLLECTIONS } from '../services/store.js';
import { createNotification } from '../services/notificationService.js';
import {
  getPlatformConfig,
  listAuditLogs,
  logAuditEvent,
  updatePlatformConfig,
} from '../services/platformService.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRoles('owner', 'admin'));

const platformConfigUpdateSchema = z.object({
  allowPublicSignup: z.boolean().optional(),
  allowGoogleLogin: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().max(400).optional(),
  announcementEnabled: z.boolean().optional(),
  announcementMessage: z.string().max(400).optional(),
  announcementType: z.enum(['info', 'warning', 'success']).optional(),
  aiInsightsEnabled: z.boolean().optional(),
  liveMarketQuotesEnabled: z.boolean().optional(),
  maxUsersPerWorkspace: z.coerce.number().int().min(1).max(200).optional(),
});

const broadcastSchema = z.object({
  title: z.string().trim().min(2).max(100),
  message: z.string().trim().min(4).max(500),
  severity: z.enum(['info', 'success', 'warning', 'danger']).default('info'),
  audience: z.enum(['all', 'admins_only']).default('all'),
});

// Safe metadata serializer (NEVER exposes password hashes or private trading data)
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
    const [snap, config] = await Promise.all([
      getDb().collection(COLLECTIONS.users).get(),
      getPlatformConfig(true),
    ]);

    const allUsers = snap.docs
      .map(sanitizeUserMeta)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const workspaceMap = new Map<
      string,
      { workspaceId: string; owner: UserProfile | null; subUsers: UserProfile[] }
    >();

    const signupByDate = new Map<string, number>();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    for (const u of allUsers) {
      const wsId = u.workspaceId || u.uid;
      const entry = workspaceMap.get(wsId) ?? {
        workspaceId: wsId,
        owner: null,
        subUsers: [],
      };
      if (u.uid === wsId) entry.owner = u;
      else entry.subUsers.push(u);
      workspaceMap.set(wsId, entry);

      const d = u.createdAt.slice(0, 10);
      signupByDate.set(d, (signupByDate.get(d) ?? 0) + 1);
    }

    const workspaces = Array.from(workspaceMap.values()).sort((a, b) => {
      if (a.owner?.role === 'owner') return -1;
      if (b.owner?.role === 'owner') return 1;
      return (b.owner?.createdAt ?? '').localeCompare(a.owner?.createdAt ?? '');
    });

    const signupTrend = Array.from(signupByDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, count]) => ({ date, count }));

    const stats = {
      totalUsers: allUsers.length,
      totalWorkspaces: workspaces.length,
      totalSubUsers: allUsers.filter((u) => (u.workspaceId || u.uid) !== u.uid).length,
      activeUsers: allUsers.filter((u) => u.status === 'active').length,
      disabledUsers: allUsers.filter((u) => u.status === 'disabled').length,
      newLast7Days: allUsers.filter((u) => u.createdAt >= sevenDaysAgo).length,
      googleUsers: allUsers.filter((u) => !u.phone && Boolean(u.email)).length,
      mobileUsers: allUsers.filter((u) => Boolean(u.phone)).length,
    };

    res.json({ stats, workspaces, users: allUsers, signupTrend, config });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/master/config — OWNER ONLY
adminRouter.get('/master/config', requireRoles('owner'), async (_req, res, next) => {
  try {
    const config = await getPlatformConfig(true);
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/master/config — OWNER ONLY: live global platform switches
adminRouter.put(
  '/master/config',
  requireRoles('owner'),
  validateBody(platformConfigUpdateSchema),
  async (req, res, next) => {
    try {
      const config = await updatePlatformConfig(req.body, req.user!.displayName);
      await logAuditEvent({
        action: 'PLATFORM_CONFIG_UPDATED',
        actorUid: req.user!.uid,
        actorName: req.user!.displayName,
        details: Object.entries(req.body)
          .map(([k, v]) => `${k}=${String(v)}`)
          .join(', '),
      });
      res.json({ config, message: 'Platform controls updated live.' });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/admin/master/audit — OWNER ONLY
adminRouter.get('/master/audit', requireRoles('owner'), async (_req, res, next) => {
  try {
    const logs = await listAuditLogs(120);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/master/broadcast — OWNER ONLY: send in-app notification to workspaces
adminRouter.post(
  '/master/broadcast',
  requireRoles('owner'),
  validateBody(broadcastSchema),
  async (req, res, next) => {
    try {
      const { title, message, severity, audience } = req.body;
      const snap = await getDb().collection(COLLECTIONS.users).get();
      const users = snap.docs.map(sanitizeUserMeta);

      // Notifications are scoped by workspaceId
      const targetWorkspaceIds = new Set<string>();
      for (const u of users) {
        if (u.status !== 'active') continue;
        if (u.role === 'owner') continue;
        if (audience === 'admins_only' && u.role !== 'admin') continue;
        targetWorkspaceIds.add(u.workspaceId || u.uid);
      }

      await Promise.all(
        Array.from(targetWorkspaceIds).map((wsId) =>
          createNotification({
            userId: wsId,
            type: 'system',
            severity,
            title,
            message,
          }),
        ),
      );

      await logAuditEvent({
        action: 'BROADCAST_SENT',
        actorUid: req.user!.uid,
        actorName: req.user!.displayName,
        details: `Sent "${title}" to ${targetWorkspaceIds.size} workspace(s) (${audience})`,
      });

      res.json({
        sentTo: targetWorkspaceIds.size,
        message: `Broadcast delivered to ${targetWorkspaceIds.size} workspace(s).`,
      });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/admin/master/storage — OWNER ONLY: per-workspace Firestore & Storage byte usage (ZERO private contents!)
adminRouter.get('/master/storage', requireRoles('owner'), async (_req, res, next) => {
  try {
    const db = getDb();
    const userSnap = await db.collection(COLLECTIONS.users).get();
    const users = userSnap.docs.map(sanitizeUserMeta);

    const workspaceInfo = new Map<
      string,
      {
        workspaceId: string;
        ownerName: string;
        ownerContact: string;
        role: string;
        docCount: number;
        firestoreBytes: number;
        storageFiles: number;
        storageBytes: number;
        collections: Record<string, number>;
      }
    >();

    const uidToWs = new Map<string, string>();
    for (const u of users) {
      const wsId = u.workspaceId || u.uid;
      uidToWs.set(u.uid, wsId);
      if (!workspaceInfo.has(wsId) && u.uid === wsId) {
        workspaceInfo.set(wsId, {
          workspaceId: wsId,
          ownerName: u.displayName,
          ownerContact: u.phone || u.email || '—',
          role: u.role,
          docCount: 0,
          firestoreBytes: 0,
          storageFiles: 0,
          storageBytes: 0,
          collections: {},
        });
      }
    }

    const trackedCollections = [
      COLLECTIONS.trades,
      COLLECTIONS.dailyJournals,
      COLLECTIONS.watchlists,
      COLLECTIONS.mistakes,
      COLLECTIONS.psychologyLogs,
      COLLECTIONS.reports,
      COLLECTIONS.notifications,
      COLLECTIONS.settings,
      COLLECTIONS.users,
    ];

    let totalDocs = 0;
    let totalFirestoreBytes = 0;

    for (const colName of trackedCollections) {
      const snap = await db.collection(colName).get();
      for (const d of snap.docs) {
        const raw = d.data() as { userId?: string; workspaceId?: string };
        // Measure serialized byte length only — NEVER inspect or return document contents
        const bytes = Buffer.byteLength(JSON.stringify(raw), 'utf8') + d.id.length + colName.length + 32;
        totalDocs += 1;
        totalFirestoreBytes += bytes;

        const targetOwner =
          colName === COLLECTIONS.users
            ? raw.workspaceId || d.id
            : colName === COLLECTIONS.settings
              ? d.id
              : raw.userId
                ? uidToWs.get(raw.userId) || raw.userId
                : null;

        if (targetOwner) {
          let ws = workspaceInfo.get(targetOwner);
          if (!ws) {
            ws = {
              workspaceId: targetOwner,
              ownerName: 'Deleted / Orphaned',
              ownerContact: targetOwner.slice(0, 10),
              role: 'unknown',
              docCount: 0,
              firestoreBytes: 0,
              storageFiles: 0,
              storageBytes: 0,
              collections: {},
            };
            workspaceInfo.set(targetOwner, ws);
          }
          ws.docCount += 1;
          ws.firestoreBytes += bytes;
          ws.collections[colName] = (ws.collections[colName] ?? 0) + 1;
        }
      }
    }

    // Measure platform auditLogs size
    let auditDocs = 0;
    let auditBytes = 0;
    const auditSnap = await db.collection('auditLogs').get();
    for (const d of auditSnap.docs) {
      auditDocs += 1;
      auditBytes += Buffer.byteLength(JSON.stringify(d.data()), 'utf8') + 32;
    }
    totalDocs += auditDocs;
    totalFirestoreBytes += auditBytes;

    // Measure Firebase Storage files safely (if Storage bucket is enabled)
    let totalStorageFiles = 0;
    let totalStorageBytes = 0;
    let storageAvailable = true;
    try {
      const [files] = await getBucket().getFiles({ prefix: 'users/' });
      for (const f of files) {
        const size = Number(f.metadata.size || 0);
        totalStorageFiles += 1;
        totalStorageBytes += size;
        const parts = f.name.split('/');
        const wsUid = parts[1];
        const wsId = wsUid ? uidToWs.get(wsUid) || wsUid : null;
        if (wsId && workspaceInfo.has(wsId)) {
          const ws = workspaceInfo.get(wsId)!;
          ws.storageFiles += 1;
          ws.storageBytes += size;
        }
      }
    } catch {
      storageAvailable = false;
    }

    const workspaces = Array.from(workspaceInfo.values()).sort(
      (a, b) => b.firestoreBytes + b.storageBytes - (a.firestoreBytes + a.storageBytes),
    );

    res.json({
      totals: {
        totalDocs,
        totalFirestoreBytes,
        firestoreFreeLimitBytes: 1024 * 1024 * 1024, // 1 GiB Spark free tier
        totalStorageFiles,
        totalStorageBytes,
        storageFreeLimitBytes: 5 * 1024 * 1024 * 1024, // 5 GiB Spark free tier
        storageAvailable,
        auditDocs,
        auditBytes,
      },
      workspaces,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/master/export-csv — OWNER ONLY: metadata CSV (zero private trading data)
adminRouter.get('/master/export-csv', requireRoles('owner'), async (_req, res, next) => {
  try {
    const snap = await getDb().collection(COLLECTIONS.users).get();
    const users = snap.docs.map(sanitizeUserMeta);
    const headers = ['UID', 'Name', 'Phone', 'Email', 'Role', 'Status', 'Workspace ID', 'Created At', 'Last Login'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = users.map((u) =>
      [u.uid, u.displayName, u.phone, u.email ?? '', u.role, u.status, u.workspaceId ?? u.uid, u.createdAt, u.lastLoginAt ?? '']
        .map(esc)
        .join(','),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="tradebook-users-directory.csv"');
    res.send([headers.join(','), ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users — creates sub-user (or new workspace account for Owner)
adminRouter.post(
  '/users',
  validateBody(createUserSchema.extend({ workspaceId: z.string().optional() })),
  async (req, res, next) => {
    try {
      if (req.body.role === 'owner') {
        throw new AppError(403, 'FORBIDDEN', 'Owner accounts cannot be created here.');
      }

      const isOwner = req.user!.role === 'owner';
      const newWorkspaceRequested = isOwner && req.body.workspaceId === '__NEW__';
      const targetWorkspaceId = newWorkspaceRequested
        ? undefined
        : isOwner && req.body.workspaceId
          ? req.body.workspaceId
          : req.user!.workspaceId;

      // Enforce max sub-users cap for non-owner admins
      if (!isOwner && targetWorkspaceId) {
        const cfg = await getPlatformConfig();
        const existingSnap = await getDb().collection(COLLECTIONS.users).get();
        const countInWs = existingSnap.docs.filter(
          (d) => ((d.data() as UserProfile).workspaceId || d.id) === targetWorkspaceId,
        ).length;
        if (countInWs >= cfg.maxUsersPerWorkspace) {
          throw new AppError(
            403,
            'WORKSPACE_LIMIT',
            `Maximum limit of ${cfg.maxUsersPerWorkspace} users per workspace reached.`,
          );
        }
      }

      const user = await createUserAccount({
        phone: req.body.phone,
        password: req.body.password,
        displayName: req.body.displayName,
        email: req.body.email || undefined,
        role: req.body.role,
        workspaceId: targetWorkspaceId,
        createdByUid: req.user!.uid,
      });

      await logAuditEvent({
        action: newWorkspaceRequested ? 'WORKSPACE_CREATED' : 'SUBUSER_CREATED',
        actorUid: req.user!.uid,
        actorName: req.user!.displayName,
        targetUid: user.uid,
        targetLabel: user.displayName,
        details: `Role: ${user.role}, Phone: ${user.phone}`,
      });

      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/admin/users/:uid/revoke — OWNER ONLY: force sign-out a user from all devices
adminRouter.post('/users/:uid/revoke', requireRoles('owner'), async (req, res, next) => {
  try {
    const targetUid = req.params.uid;
    await getAdminAuth().revokeRefreshTokens(targetUid);
    await logAuditEvent({
      action: 'SESSIONS_REVOKED',
      actorUid: req.user!.uid,
      actorName: req.user!.displayName,
      targetUid,
      details: 'Forced logout on all active devices',
    });
    res.json({ message: 'All active sessions revoked for user.' });
  } catch (err) {
    next(err);
  }
});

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

      if (!isOwner && (existing.workspaceId || existing.uid) !== req.user!.workspaceId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only manage users in your own workspace.');
      }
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

      await logAuditEvent({
        action: req.body.newPassword ? 'PASSWORD_RESET_BY_ADMIN' : 'USER_UPDATED',
        actorUid: req.user!.uid,
        actorName: req.user!.displayName,
        targetUid,
        targetLabel: req.body.displayName ?? existing.displayName,
        details: Object.keys(req.body).join(', '),
      });

      const updatedSnap = await ref.get();
      res.json({ user: sanitizeUserMeta(updatedSnap) });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/admin/users/:uid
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

    if (existing.role === 'owner') {
      throw new AppError(403, 'OWNER_PROTECTED', 'The Owner account is protected and cannot be deleted.');
    }
    if (!isOwner && (existing.workspaceId || existing.uid) !== req.user!.workspaceId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only delete users in your own workspace.');
    }

    const batch = db.batch();
    batch.delete(userRef);
    batch.delete(db.collection(COLLECTIONS.authCredentials).doc(targetUid));
    batch.delete(db.collection(COLLECTIONS.passwordResets).doc(targetUid));
    if ((existing.workspaceId || existing.uid) === targetUid) {
      batch.delete(db.collection(COLLECTIONS.settings).doc(targetUid));
    }
    await batch.commit();

    try {
      await getAdminAuth().deleteUser(targetUid);
    } catch {
      // May already be removed from Firebase Auth
    }

    await logAuditEvent({
      action: 'USER_DELETED',
      actorUid: req.user!.uid,
      actorName: req.user!.displayName,
      targetUid,
      targetLabel: existing.displayName,
      details: `Deleted ${existing.role} account`,
    });

    res.json({ message: 'User account deleted.', uid: targetUid });
  } catch (err) {
    next(err);
  }
});
