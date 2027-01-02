import { Router } from 'express';
import { z } from 'zod';
import type { BrokerConnectionPublic, BrokerId } from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { encryptSecret, maskSecret } from '../services/crypto.js';
import {
  BROKER_CONNECTIONS_COLLECTION,
  BROKER_META,
  syncBrokerTradesForWorkspace,
  validateDhanToken,
  type StoredBrokerConnection,
} from '../services/brokerSyncService.js';
import {
  createBrokerOAuthStartUrl,
  getBrokerCallbackUrl,
  handleBrokerOAuthCallback,
  isOAuthConfigured,
} from '../services/brokerOAuthService.js';
import { logAuditEvent } from '../services/platformService.js';

export const brokersRouter = Router();

const brokerIdSchema = z.enum(['dhan', 'upstox', 'zerodha', 'fyers', 'angelone']);

const connectBrokerSchema = z.object({
  broker: brokerIdSchema,
  apiKey: z.string().trim().max(256).optional().default(''),
  clientId: z.string().trim().max(128).optional().default(''),
  accessToken: z.string().trim().min(10, 'Enter a valid read-only access token').max(2048),
  sandbox: z.boolean().optional().default(false),
});

const toPublic = (doc: StoredBrokerConnection): BrokerConnectionPublic => ({
  id: doc.id,
  broker: doc.broker,
  label: doc.label,
  clientIdMasked: doc.clientIdMasked,
  status: doc.status,
  ...(doc.lastSyncedAt ? { lastSyncedAt: doc.lastSyncedAt } : {}),
  ...(typeof doc.lastSyncCount === 'number' ? { lastSyncCount: doc.lastSyncCount } : {}),
  ...(doc.lastSyncError ? { lastSyncError: doc.lastSyncError } : {}),
  updatedAt: doc.updatedAt,
});

// Public OAuth callback endpoint (validated via single-use CSRF `state` token stored in Firestore!)
brokersRouter.get('/oauth/:broker/callback', async (req, res) => {
  const parsed = brokerIdSchema.safeParse(req.params.broker);
  if (!parsed.success) {
    res.status(400).send('Unsupported broker.');
    return;
  }
  const { redirectTo } = await handleBrokerOAuthCallback(
    parsed.data,
    req.query as Record<string, unknown>,
  );
  res.redirect(302, redirectTo);
});

// All remaining broker routes require authenticated user
brokersRouter.use(requireAuth);

// GET /api/brokers — catalog (with oauthConfigured flag & callback URL) + connected accounts
brokersRouter.get('/', async (req, res, next) => {
  try {
    const workspaceId = req.user!.workspaceId;
    const snap = await getDb()
      .collection(BROKER_CONNECTIONS_COLLECTION)
      .where('workspaceId', '==', workspaceId)
      .get();

    const connections = snap.docs
      .map((d) => toPublic(d.data() as StoredBrokerConnection))
      .sort((a, b) => a.broker.localeCompare(b.broker));

    res.json({
      supportedBrokers: Object.entries(BROKER_META).map(([id, meta]) => {
        const brokerId = id as BrokerId;
        return {
          id: brokerId,
          ...meta,
          oauthConfigured: isOAuthConfigured(brokerId),
          oauthSupported: brokerId !== 'dhan',
          callbackUrl: getBrokerCallbackUrl(brokerId),
        };
      }),
      connections,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/brokers/oauth/:broker/start — initiates 1-click official broker login
brokersRouter.get('/oauth/:broker/start', requireWriteAccess, async (req, res, next) => {
  try {
    const parsed = brokerIdSchema.safeParse(req.params.broker);
    if (!parsed.success) {
      throw new AppError(400, 'UNSUPPORTED_BROKER', 'Unsupported broker ID.');
    }
    const result = await createBrokerOAuthStartUrl({
      broker: parsed.data,
      workspaceId: req.user!.workspaceId,
      actorUid: req.user!.uid,
      actorName: req.user!.displayName,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/brokers/connect — manual token fallback (AES-256-GCM encrypted server-side)
brokersRouter.post(
  '/connect',
  requireWriteAccess,
  validateBody(connectBrokerSchema),
  async (req, res, next) => {
    try {
      const workspaceId = req.user!.workspaceId;
      const { broker, apiKey, clientId, accessToken, sandbox } = req.body as {
        broker: BrokerId;
        apiKey: string;
        clientId: string;
        accessToken: string;
        sandbox: boolean;
      };
      const meta = BROKER_META[broker];

      if (meta.needsApiKey && !apiKey) {
        throw new AppError(400, 'MISSING_API_KEY', `${meta.name} requires an API Key / App ID.`);
      }
      if (meta.needsClientId && !clientId && !sandbox) {
        throw new AppError(400, 'MISSING_CLIENT_ID', `${meta.name} requires a Client ID.`);
      }

      // Immediately verify Dhan access token via official /v2/profile endpoint
      let resolvedClientId = clientId;
      if (broker === 'dhan') {
        const profile = await validateDhanToken(accessToken, sandbox);
        if (profile.dhanClientId && !resolvedClientId) {
          resolvedClientId = profile.dhanClientId;
        }
      }

      const docId = `${workspaceId}_${broker}`;
      const now = new Date().toISOString();
      const maskedSource = resolvedClientId || apiKey || accessToken;

      const record: StoredBrokerConnection = {
        id: docId,
        workspaceId,
        broker,
        label: sandbox ? `${meta.name} (Sandbox)` : meta.name,
        clientIdMasked: maskSecret(maskedSource),
        sandbox,
        ...(apiKey ? { encryptedApiKey: encryptSecret(apiKey) } : {}),
        ...(resolvedClientId ? { encryptedClientId: encryptSecret(resolvedClientId) } : {}),
        encryptedAccessToken: encryptSecret(accessToken),
        status: 'connected',
        updatedAt: now,
      };

      await getDb().collection(BROKER_CONNECTIONS_COLLECTION).doc(docId).set(record);
      await logAuditEvent({
        action: 'BROKER_CONNECTED',
        actorUid: req.user!.uid,
        actorName: req.user!.displayName,
        details: `Connected ${meta.name} (read-only token)`,
      });

      res.status(201).json({ connection: toPublic(record) });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/brokers/:broker/sync — pulls executed trades via read-only API & deduplicates
brokersRouter.post('/:broker/sync', requireWriteAccess, async (req, res, next) => {
  try {
    const parsed = brokerIdSchema.safeParse(req.params.broker);
    if (!parsed.success) {
      throw new AppError(400, 'UNSUPPORTED_BROKER', 'Unsupported broker ID.');
    }
    const result = await syncBrokerTradesForWorkspace(req.user!.workspaceId, parsed.data);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/brokers/:broker — removes encrypted broker credentials permanently
brokersRouter.delete('/:broker', requireWriteAccess, async (req, res, next) => {
  try {
    const parsed = brokerIdSchema.safeParse(req.params.broker);
    if (!parsed.success) {
      throw new AppError(400, 'UNSUPPORTED_BROKER', 'Unsupported broker ID.');
    }
    const docId = `${req.user!.workspaceId}_${parsed.data}`;
    await getDb().collection(BROKER_CONNECTIONS_COLLECTION).doc(docId).delete();
    res.json({ message: `${BROKER_META[parsed.data].name} disconnected.` });
  } catch (err) {
    next(err);
  }
});
