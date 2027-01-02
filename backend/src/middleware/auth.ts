import type { Request, Response, NextFunction } from 'express';
import type { UserProfile, UserRole } from '@tradebook/shared';
import { getAdminAuth, getDb, isFirebaseAdminReady, getFirebaseInitError } from '../config/firebase.js';
import { getPlatformConfig } from '../services/platformService.js';

export interface AuthUser {
  uid: string;
  workspaceId: string;
  phone: string;
  displayName: string;
  email?: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const ensureFirebaseReady = (_req: Request, res: Response, next: NextFunction): void => {
  if (!isFirebaseAdminReady()) {
    res.status(503).json({
      error: 'SERVICE_UNAVAILABLE',
      message:
        getFirebaseInitError() ??
        'Firebase Admin SDK is not configured on the backend server.',
    });
    return;
  }
  next();
};

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    if (!isFirebaseAdminReady()) {
      res.status(503).json({
        error: 'SERVICE_UNAVAILABLE',
        message: getFirebaseInitError() ?? 'Firebase Admin SDK is not configured.',
      });
      return;
    }

    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication token is required.',
      });
      return;
    }

    const idToken = header.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid authorization header.' });
      return;
    }

    // Check revocation to support immediate logout / password reset invalidation
    const decoded = await getAdminAuth().verifyIdToken(idToken, true);
    const userDoc = await getDb().collection('users').doc(decoded.uid).get();

    if (!userDoc.exists) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'User profile not found.' });
      return;
    }

    const profile = userDoc.data() as UserProfile;
    if (profile.status === 'disabled') {
      res.status(403).json({
        error: 'ACCOUNT_DISABLED',
        message: 'Your account has been disabled. Contact the administrator.',
      });
      return;
    }

    req.user = {
      uid: decoded.uid,
      workspaceId: profile.workspaceId || decoded.uid,
      phone: profile.phone,
      displayName: profile.displayName,
      email: profile.email,
      role: profile.role,
    };

    // Enforce global maintenance mode for non-owners (allow /auth/me & /auth/logout so UI handles cleanly)
    if (profile.role !== 'owner' && !req.originalUrl.includes('/api/auth/')) {
      const cfg = await getPlatformConfig();
      if (cfg.maintenanceMode) {
        res.status(503).json({
          error: 'MAINTENANCE',
          message: cfg.maintenanceMessage || 'Scheduled maintenance in progress.',
        });
        return;
      }
    }

    next();
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/id-token-revoked' || code === 'auth/id-token-expired') {
      res.status(401).json({
        error: 'SESSION_EXPIRED',
        message: 'Your session has expired. Please sign in again.',
      });
      return;
    }
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Could not verify authentication token.',
    });
  }
};

export const requireRoles = (...allowed: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      });
      return;
    }
    next();
  };
};

export const requireWriteAccess = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }
  if (req.user.role === 'viewer') {
    res.status(403).json({
      error: 'READ_ONLY_ROLE',
      message: 'Read-only viewer accounts cannot modify trading records.',
    });
    return;
  }
  next();
};
