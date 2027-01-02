import crypto from 'node:crypto';
import type { BrokerId } from '@tradebook/shared';
import { env } from '../config/env.js';
import { getDb } from '../config/firebase.js';
import { AppError } from '../middleware/errorHandler.js';
import { encryptSecret, maskSecret } from './crypto.js';
import {
  BROKER_CONNECTIONS_COLLECTION,
  BROKER_META,
  type StoredBrokerConnection,
} from './brokerSyncService.js';
import { logAuditEvent } from './platformService.js';

const OAUTH_STATES_COLLECTION = 'brokerOAuthStates';

export const getBrokerCallbackUrl = (broker: BrokerId): string => {
  const base = (env.BACKEND_PUBLIC_URL || 'https://zahid-tradebook-api.onrender.com').replace(/\/$/, '');
  return `${base}/api/brokers/oauth/${broker}/callback`;
};

export const getPrimaryFrontendUrl = (): string => {
  const first = env.FRONTEND_ORIGIN.split(',')[0]?.trim();
  return (first || 'https://tradebook-gray-seven.vercel.app').replace(/\/$/, '');
};

export const isOAuthConfigured = (broker: BrokerId): boolean => {
  switch (broker) {
    case 'upstox':
      return Boolean(env.UPSTOX_CLIENT_ID?.trim() && env.UPSTOX_CLIENT_SECRET?.trim());
    case 'fyers':
      return Boolean(env.FYERS_APP_ID?.trim() && env.FYERS_SECRET_KEY?.trim());
    case 'zerodha':
      return Boolean(env.ZERODHA_API_KEY?.trim() && env.ZERODHA_API_SECRET?.trim());
    case 'angelone':
      return Boolean(env.ANGELONE_API_KEY?.trim());
    case 'dhan':
    default:
      return false;
  }
};

export const createBrokerOAuthStartUrl = async (params: {
  broker: BrokerId;
  workspaceId: string;
  actorUid: string;
  actorName: string;
}): Promise<{ authUrl: string; redirectUri: string }> => {
  const { broker, workspaceId, actorUid, actorName } = params;
  if (!isOAuthConfigured(broker)) {
    throw new AppError(
      400,
      'OAUTH_NOT_CONFIGURED',
      `1-click OAuth for ${BROKER_META[broker].name} is not configured yet on the server. Add its app credentials in Render or connect with a manual token.`,
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getBrokerCallbackUrl(broker);
  const now = Date.now();

  await getDb().collection(OAUTH_STATES_COLLECTION).doc(state).set({
    state,
    broker,
    workspaceId,
    actorUid,
    actorName,
    expiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
    createdAt: new Date(now).toISOString(),
  });

  let authUrl = '';
  if (broker === 'upstox') {
    const qs = new URLSearchParams({
      response_type: 'code',
      client_id: env.UPSTOX_CLIENT_ID!.trim(),
      redirect_uri: redirectUri,
      state,
    });
    authUrl = `https://api.upstox.com/v2/login/authorization/dialog?${qs.toString()}`;
  } else if (broker === 'fyers') {
    const qs = new URLSearchParams({
      client_id: env.FYERS_APP_ID!.trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
    });
    authUrl = `https://api-t1.fyers.in/api/v3/generate-authcode?${qs.toString()}`;
  } else if (broker === 'zerodha') {
    const qs = new URLSearchParams({
      v: '3',
      api_key: env.ZERODHA_API_KEY!.trim(),
      redirect_params: `state=${state}`,
    });
    authUrl = `https://kite.zerodha.com/connect/login?${qs.toString()}`;
  } else if (broker === 'angelone') {
    const qs = new URLSearchParams({
      api_key: env.ANGELONE_API_KEY!.trim(),
      state,
    });
    authUrl = `https://smartapi.angelone.in/publisher-login?${qs.toString()}`;
  }

  return { authUrl, redirectUri };
};

export const handleBrokerOAuthCallback = async (
  broker: BrokerId,
  query: Record<string, unknown>,
): Promise<{ redirectTo: string }> => {
  const frontendBase = getPrimaryFrontendUrl();
  const state = typeof query.state === 'string' ? query.state.trim() : '';

  if (!state) {
    return {
      redirectTo: `${frontendBase}/brokers?oauth_error=${encodeURIComponent('Missing OAuth state token. Please try connecting again.')}`,
    };
  }

  const stateRef = getDb().collection(OAUTH_STATES_COLLECTION).doc(state);
  const stateSnap = await stateRef.get();
  if (!stateSnap.exists) {
    return {
      redirectTo: `${frontendBase}/brokers?oauth_error=${encodeURIComponent('OAuth session expired or invalid. Please click Connect again.')}`,
    };
  }

  const saved = stateSnap.data() as {
    broker: BrokerId;
    workspaceId: string;
    actorUid: string;
    actorName: string;
    expiresAt: string;
  };
  // Single-use CSRF state token: delete immediately
  await stateRef.delete();

  if (saved.broker !== broker || new Date(saved.expiresAt).getTime() < Date.now()) {
    return {
      redirectTo: `${frontendBase}/brokers?oauth_error=${encodeURIComponent('OAuth session expired. Please try again.')}`,
    };
  }

  try {
    let accessToken = '';
    let apiKeyToStore = '';
    let labelHint = '';
    const redirectUri = getBrokerCallbackUrl(broker);

    if (broker === 'upstox') {
      const code = typeof query.code === 'string' ? query.code.trim() : '';
      if (!code) throw new Error('Missing authorization code from Upstox.');
      const body = new URLSearchParams({
        code,
        client_id: env.UPSTOX_CLIENT_ID!.trim(),
        client_secret: env.UPSTOX_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      });
      const res = await fetch('https://api.upstox.com/v2/login/authorization/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
      });
      const json = (await res.json()) as { access_token?: string; user_id?: string; message?: string };
      if (!res.ok || !json.access_token) {
        throw new Error(json.message || `Upstox token exchange failed (${res.status}).`);
      }
      accessToken = json.access_token;
      labelHint = json.user_id || accessToken;
    } else if (broker === 'fyers') {
      const authCode =
        typeof query.auth_code === 'string'
          ? query.auth_code.trim()
          : typeof query.code === 'string'
            ? query.code.trim()
            : '';
      if (!authCode) throw new Error('Missing auth_code from Fyers.');
      const appId = env.FYERS_APP_ID!.trim();
      const secret = env.FYERS_SECRET_KEY!.trim();
      const appIdHash = crypto.createHash('sha256').update(`${appId}:${secret}`).digest('hex');

      const res = await fetch('https://api-t1.fyers.in/api/v3/validate-authcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          appIdHash,
          code: authCode,
        }),
      });
      const json = (await res.json()) as { access_token?: string; message?: string };
      if (!res.ok || !json.access_token) {
        throw new Error(json.message || `Fyers token exchange failed (${res.status}).`);
      }
      accessToken = json.access_token;
      apiKeyToStore = appId;
      labelHint = appId;
    } else if (broker === 'zerodha') {
      const requestToken = typeof query.request_token === 'string' ? query.request_token.trim() : '';
      if (!requestToken) throw new Error('Missing request_token from Zerodha.');
      const apiKey = env.ZERODHA_API_KEY!.trim();
      const apiSecret = env.ZERODHA_API_SECRET!.trim();
      const checksum = crypto
        .createHash('sha256')
        .update(`${apiKey}${requestToken}${apiSecret}`)
        .digest('hex');

      const body = new URLSearchParams({
        api_key: apiKey,
        request_token: requestToken,
        checksum,
      });
      const res = await fetch('https://api.kite.trade/session/token', {
        method: 'POST',
        headers: {
          'X-Kite-Version': '3',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      const json = (await res.json()) as {
        data?: { access_token?: string; user_id?: string };
        message?: string;
      };
      if (!res.ok || !json.data?.access_token) {
        throw new Error(json.message || `Zerodha session exchange failed (${res.status}).`);
      }
      accessToken = json.data.access_token;
      apiKeyToStore = apiKey;
      labelHint = json.data.user_id || apiKey;
    } else if (broker === 'angelone') {
      const jwt =
        typeof query.auth_token === 'string'
          ? query.auth_token.trim()
          : typeof query.jwtToken === 'string'
            ? query.jwtToken.trim()
            : '';
      if (!jwt) throw new Error('Missing auth_token from Angel One.');
      accessToken = jwt;
      apiKeyToStore = env.ANGELONE_API_KEY!.trim();
      labelHint = apiKeyToStore;
    } else {
      throw new Error('OAuth is not supported for this broker yet.');
    }

    const docId = `${saved.workspaceId}_${broker}`;
    const now = new Date().toISOString();
    const record: StoredBrokerConnection = {
      id: docId,
      workspaceId: saved.workspaceId,
      broker,
      label: BROKER_META[broker].name,
      clientIdMasked: maskSecret(labelHint),
      ...(apiKeyToStore ? { encryptedApiKey: encryptSecret(apiKeyToStore) } : {}),
      encryptedAccessToken: encryptSecret(accessToken),
      status: 'connected',
      updatedAt: now,
    };

    await getDb().collection(BROKER_CONNECTIONS_COLLECTION).doc(docId).set(record);
    await logAuditEvent({
      action: 'BROKER_OAUTH_CONNECTED',
      actorUid: saved.actorUid,
      actorName: saved.actorName,
      details: `Connected ${BROKER_META[broker].name} via 1-click OAuth`,
    });

    return {
      redirectTo: `${frontendBase}/brokers?connected=${encodeURIComponent(broker)}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'OAuth connection failed.';
    return {
      redirectTo: `${frontendBase}/brokers?oauth_error=${encodeURIComponent(msg)}`,
    };
  }
};
