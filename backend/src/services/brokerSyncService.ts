import {
  calculateTradePnL,
  type BrokerId,
  type BrokerSyncResult,
  type Exchange,
  type Trade,
  type TradeSegment,
  type TradeSide,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { AppError } from '../middleware/errorHandler.js';
import { decryptSecret } from './crypto.js';
import { COLLECTIONS, getUserSettings, listUserTrades } from './store.js';

export const BROKER_CONNECTIONS_COLLECTION = 'brokerConnections';

export interface RawBrokerFill {
  fillId: string;
  symbol: string;
  exchange: Exchange;
  segment: TradeSegment;
  side: TradeSide;
  quantity: number;
  price: number;
  tradeDate: string; // YYYY-MM-DD
  tradeTime: string; // HH:mm
}

export interface StoredBrokerConnection {
  id: string;
  workspaceId: string;
  broker: BrokerId;
  label: string;
  clientIdMasked: string;
  sandbox?: boolean;
  encryptedApiKey?: string;
  encryptedAccessToken: string;
  encryptedClientId?: string;
  status: 'connected' | 'expired' | 'error';
  lastSyncedAt?: string;
  lastSyncCount?: number;
  lastSyncError?: string;
  updatedAt: string;
}

export const BROKER_META: Record<
  BrokerId,
  { name: string; needsApiKey: boolean; needsClientId: boolean; docsUrl: string; cost: string }
> = {
  dhan: {
    name: 'Dhan',
    needsApiKey: false,
    needsClientId: true,
    docsUrl: 'https://dhanhq.co/docs/v2/',
    cost: 'Free API',
  },
  upstox: {
    name: 'Upstox',
    needsApiKey: false,
    needsClientId: false,
    docsUrl: 'https://upstox.com/developer/api-documentation/',
    cost: 'Free API',
  },
  zerodha: {
    name: 'Zerodha Kite',
    needsApiKey: true,
    needsClientId: false,
    docsUrl: 'https://kite.trade/docs/connect/v3/',
    cost: 'Paid API (Kite Connect)',
  },
  fyers: {
    name: 'Fyers',
    needsApiKey: true,
    needsClientId: false,
    docsUrl: 'https://myapi.fyers.in/docsv3',
    cost: 'Free API',
  },
  angelone: {
    name: 'Angel One (SmartAPI)',
    needsApiKey: true,
    needsClientId: false,
    docsUrl: 'https://smartapi.angelone.in/docs',
    cost: 'Free API',
  },
};

const normalizeExchange = (raw?: string): Exchange => {
  const s = (raw || '').toUpperCase();
  if (s.includes('NFO') || s.includes('NSE_FO')) return 'NFO';
  if (s.includes('BFO') || s.includes('BSE_FO')) return 'BFO';
  if (s.includes('MCX')) return 'MCX';
  if (s.includes('CDS')) return 'CDS';
  if (s.includes('BSE')) return 'BSE';
  return 'NSE';
};

const normalizeSegment = (rawProduct?: string, rawExchange?: string, symbol?: string): TradeSegment => {
  const ex = (rawExchange || '').toUpperCase();
  const sym = (symbol || '').toUpperCase();
  const prod = (rawProduct || '').toUpperCase();
  if (ex.includes('FO') || ex.includes('NFO') || ex.includes('BFO')) {
    if (/(CE|PE)$/.test(sym) || /\d(CE|PE)\b/.test(sym)) return 'Options';
    return 'Futures';
  }
  if (prod === 'CNC' || prod === 'D' || prod === 'DELIVERY') return 'Swing Trading';
  if (prod === 'MIS' || prod === 'I' || prod === 'INTRADAY') return 'Intraday';
  return 'Intraday';
};

const parseDateTimeParts = (raw?: string): { tradeDate: string; tradeTime: string } => {
  const fallbackDate = new Date().toISOString().slice(0, 10);
  if (!raw) return { tradeDate: fallbackDate, tradeTime: '' };
  const s = String(raw).trim();
  // Match YYYY-MM-DD HH:mm(:ss) or ISO
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (isoMatch) return { tradeDate: isoMatch[1], tradeTime: isoMatch[2] };
  // Match DD-MM-YYYY or DD-MMM-YYYY HH:mm
  const timeMatch = s.match(/(\d{2}:\d{2})/);
  return { tradeDate: fallbackDate, tradeTime: timeMatch ? timeMatch[1] : '' };
};

const brokerFetch = async (url: string, headers: Record<string, string>): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

export const validateDhanToken = async (
  accessToken: string,
  sandbox = false,
): Promise<{ dhanClientId?: string; tokenValidity?: string }> => {
  const baseUrl = sandbox ? 'https://sandbox.dhan.co/v2' : 'https://api.dhan.co/v2';
  const res = await brokerFetch(`${baseUrl}/profile`, {
    'access-token': accessToken,
  });
  if (res.status === 401 || res.status === 403) {
    throw new AppError(
      401,
      'INVALID_BROKER_TOKEN',
      `Invalid or expired Dhan ${sandbox ? 'Sandbox' : 'Live'} access token.`,
    );
  }
  if (!res.ok) {
    // Some sandbox environments may not expose /profile; don't block valid tokens on 404
    if (sandbox && res.status === 404) return {};
    const body = await res.text().catch(() => '');
    throw new AppError(
      502,
      'BROKER_API_ERROR',
      `Could not verify Dhan token (HTTP ${res.status}). ${body.slice(0, 120)}`,
    );
  }
  const json = (await res.json()) as { dhanClientId?: string; tokenValidity?: string };
  return json;
};

/**
 * Fetches executed trades from the broker's official READ-ONLY tradebook API.
 */
const fetchFillsFromBroker = async (
  broker: BrokerId,
  creds: { apiKey?: string; clientId?: string; accessToken: string; sandbox?: boolean },
): Promise<RawBrokerFill[]> => {
  let res: Response;

  if (broker === 'dhan') {
    const baseUrl = creds.sandbox ? 'https://sandbox.dhan.co/v2' : 'https://api.dhan.co/v2';
    res = await brokerFetch(`${baseUrl}/trades`, {
      'access-token': creds.accessToken,
      ...(creds.clientId ? { 'client-id': creds.clientId } : {}),
    });
  } else if (broker === 'upstox') {
    res = await brokerFetch('https://api.upstox.com/v2/order/trades/get-trades-for-day', {
      Authorization: `Bearer ${creds.accessToken}`,
    });
  } else if (broker === 'zerodha') {
    if (!creds.apiKey) throw new AppError(400, 'MISSING_API_KEY', 'Zerodha Kite API Key is required.');
    res = await brokerFetch('https://api.kite.trade/trades', {
      'X-Kite-Version': '3',
      Authorization: `token ${creds.apiKey}:${creds.accessToken}`,
    });
  } else if (broker === 'fyers') {
    if (!creds.apiKey) throw new AppError(400, 'MISSING_API_KEY', 'Fyers App ID is required.');
    res = await brokerFetch('https://api-t1.fyers.in/api/v3/tradebook', {
      Authorization: `${creds.apiKey}:${creds.accessToken}`,
    });
  } else if (broker === 'angelone') {
    if (!creds.apiKey) throw new AppError(400, 'MISSING_API_KEY', 'Angel One API Key is required.');
    res = await brokerFetch(
      'https://apiconnect.angelone.in/rest/secure/angelbroking/order/v1/getTradeBook',
      {
        Authorization: `Bearer ${creds.accessToken}`,
        'X-PrivateKey': creds.apiKey,
        'X-UserType': 'USER',
        'X-SourceID': 'WEB',
      },
    );
  } else {
    throw new AppError(400, 'UNSUPPORTED_BROKER', 'Unsupported broker.');
  }

  if (res.status === 401 || res.status === 403) {
    throw new AppError(
      401,
      'BROKER_TOKEN_EXPIRED',
      `${BROKER_META[broker].name} access token expired or invalid. SEBI requires daily reconnection — paste a fresh read-only access token.`,
    );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new AppError(
      502,
      'BROKER_API_ERROR',
      `${BROKER_META[broker].name} returned HTTP ${res.status}. ${body.slice(0, 140)}`,
    );
  }

  const json = (await res.json()) as Record<string, unknown>;
  const list: Array<Record<string, unknown>> = Array.isArray(json)
    ? (json as Array<Record<string, unknown>>)
    : Array.isArray(json.data)
      ? (json.data as Array<Record<string, unknown>>)
      : Array.isArray(json.tradeBook)
        ? (json.tradeBook as Array<Record<string, unknown>>)
        : [];

  return list
    .map((row, idx): RawBrokerFill | null => {
      const symbol = String(
        row.tradingSymbol ?? row.tradingsymbol ?? row.symbol ?? row.instrument_token ?? '',
      ).trim();
      const qty = Number(
        row.tradedQuantity ?? row.quantity ?? row.tradedQty ?? row.fillsize ?? 0,
      );
      const price = Number(
        row.tradedPrice ?? row.average_price ?? row.tradePrice ?? row.fillprice ?? row.averagePrice ?? 0,
      );
      if (!symbol || qty <= 0 || price <= 0) return null;

      const rawSide = String(row.transactionType ?? row.transaction_type ?? row.side ?? '').toUpperCase();
      const side: TradeSide = rawSide === '-1' || rawSide.startsWith('S') ? 'SELL' : 'BUY';
      const exchange = normalizeExchange(String(row.exchangeSegment ?? row.exchange ?? 'NSE'));
      const segment = normalizeSegment(
        String(row.productType ?? row.product ?? ''),
        String(row.exchangeSegment ?? row.exchange ?? ''),
        symbol,
      );
      const dt = parseDateTimeParts(
        String(row.exchangeTime ?? row.fill_timestamp ?? row.orderDateTime ?? row.filltime ?? ''),
      );
      const fillId = String(
        row.exchangeTradeId ?? row.trade_id ?? row.tradeNumber ?? row.fillid ?? row.orderId ?? `${dt.tradeDate}_${symbol}_${side}_${qty}_${price}_${idx}`,
      );

      return {
        fillId,
        symbol,
        exchange,
        segment,
        side,
        quantity: qty,
        price,
        tradeDate: dt.tradeDate,
        tradeTime: dt.tradeTime,
      };
    })
    .filter((f): f is RawBrokerFill => f !== null);
};

/**
 * Pure FIFO pairing engine (exportable for unit tests!):
 * Pairs opposing BUY & SELL fills on the same symbol & date into complete round-trip trades.
 * Unmatched fills become Open trades so nothing is lost.
 */
export const pairBrokerFills = (
  fills: RawBrokerFill[],
): Array<{
  symbol: string;
  exchange: Exchange;
  segment: TradeSegment;
  side: TradeSide;
  quantity: number;
  entryPrice: number;
  exitPrice: number | null;
  tradeDate: string;
  entryTime: string;
  exitTime: string;
  syncKey: string;
}> => {
  const ordered = [...fills].sort((a, b) => {
    if (a.tradeDate !== b.tradeDate) return a.tradeDate.localeCompare(b.tradeDate);
    if (a.tradeTime !== b.tradeTime) return a.tradeTime.localeCompare(b.tradeTime);
    return a.fillId.localeCompare(b.fillId);
  });

  const openQueues = new Map<string, RawBrokerFill[]>();
  const paired: Array<{
    symbol: string;
    exchange: Exchange;
    segment: TradeSegment;
    side: TradeSide;
    quantity: number;
    entryPrice: number;
    exitPrice: number | null;
    tradeDate: string;
    entryTime: string;
    exitTime: string;
    syncKey: string;
  }> = [];

  for (const fill of ordered) {
    const key = `${fill.tradeDate}::${fill.symbol.toUpperCase()}`;
    const queue = openQueues.get(key) ?? [];
    let remainingQty = fill.quantity;

    while (remainingQty > 0 && queue.length > 0 && queue[0].side !== fill.side) {
      const open = queue[0];
      const matchQty = Math.min(open.quantity, remainingQty);
      paired.push({
        symbol: open.symbol,
        exchange: open.exchange,
        segment: open.segment,
        side: open.side,
        quantity: matchQty,
        entryPrice: open.price,
        exitPrice: fill.price,
        tradeDate: open.tradeDate,
        entryTime: open.tradeTime,
        exitTime: fill.tradeTime,
        syncKey: `${open.fillId}__${fill.fillId}__${matchQty}`,
      });
      open.quantity -= matchQty;
      remainingQty -= matchQty;
      if (open.quantity <= 0) queue.shift();
    }

    if (remainingQty > 0) {
      queue.push({ ...fill, quantity: remainingQty });
    }
    openQueues.set(key, queue);
  }

  // Remaining unmatched fills -> Open trades
  for (const queue of openQueues.values()) {
    for (const open of queue) {
      paired.push({
        symbol: open.symbol,
        exchange: open.exchange,
        segment: open.segment,
        side: open.side,
        quantity: open.quantity,
        entryPrice: open.price,
        exitPrice: null,
        tradeDate: open.tradeDate,
        entryTime: open.tradeTime,
        exitTime: '',
        syncKey: `open__${open.fillId}__${open.quantity}`,
      });
    }
  }

  return paired;
};

export const syncBrokerTradesForWorkspace = async (
  workspaceId: string,
  broker: BrokerId,
): Promise<BrokerSyncResult> => {
  const connId = `${workspaceId}_${broker}`;
  const connRef = getDb().collection(BROKER_CONNECTIONS_COLLECTION).doc(connId);
  const connSnap = await connRef.get();

  if (!connSnap.exists) {
    throw new AppError(404, 'BROKER_NOT_CONNECTED', `${BROKER_META[broker].name} is not connected.`);
  }

  const conn = connSnap.data() as StoredBrokerConnection;
  const creds = {
    accessToken: decryptSecret(conn.encryptedAccessToken),
    sandbox: Boolean(conn.sandbox),
    ...(conn.encryptedApiKey ? { apiKey: decryptSecret(conn.encryptedApiKey) } : {}),
    ...(conn.encryptedClientId ? { clientId: decryptSecret(conn.encryptedClientId) } : {}),
  };

  let fills: RawBrokerFill[];
  try {
    fills = await fetchFillsFromBroker(broker, creds);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Sync failed';
    await connRef.update({
      status: err instanceof AppError && err.statusCode === 401 ? 'expired' : 'error',
      lastSyncError: msg,
      updatedAt: new Date().toISOString(),
    });
    throw err;
  }

  const paired = pairBrokerFills(fills);
  const [settings, existingTrades] = await Promise.all([
    getUserSettings(workspaceId),
    listUserTrades(workspaceId),
  ]);

  const existingKeys = new Set(
    existingTrades
      .map((t) => (t.tags ?? []).find((tag) => tag.startsWith(`sync:${broker}:`)))
      .filter((k): k is string => Boolean(k)),
  );

  const db = getDb();
  const batch = db.batch();
  const now = new Date().toISOString();

  let imported = 0;
  let skipped = 0;
  let closedCount = 0;
  let openCount = 0;

  for (const leg of paired) {
    const syncTag = `sync:${broker}:${leg.syncKey}`;
    if (existingKeys.has(syncTag)) {
      skipped += 1;
      continue;
    }

    const calc = calculateTradePnL({
      side: leg.side,
      entryPrice: leg.entryPrice,
      exitPrice: leg.exitPrice,
      quantity: leg.quantity,
      lotSize: 1, // Broker tradebooks return exact executed units
      segment: leg.segment === 'Options' || leg.segment === 'Futures' ? 'Intraday' : leg.segment,
      brokerageConfig: settings.defaultBrokerage,
      autoCalculateCharges: true,
    });

    const ref = db.collection(COLLECTIONS.trades).doc();
    const trade: Trade = {
      id: ref.id,
      userId: workspaceId,
      tradeDate: leg.tradeDate,
      entryTime: leg.entryTime,
      exitTime: leg.exitTime,
      instrument: leg.symbol,
      symbol: leg.symbol,
      exchange: leg.exchange,
      segment: leg.segment,
      strategy: 'Broker Sync',
      side: leg.side,
      entryPrice: leg.entryPrice,
      exitPrice: calc.weightedExitPrice,
      quantity: leg.quantity,
      lotSize: 1,
      partialExits: [],
      targetPrice: null,
      stopLoss: null,
      capitalUsed: calc.capitalUsed,
      grossPnL: calc.grossPnL,
      brokerage: calc.brokerage,
      otherCharges: calc.otherCharges,
      netPnL: calc.netPnL,
      returnPct: calc.returnPct,
      riskRewardRatio: null,
      plannedRiskAmount: null,
      outcome: calc.outcome,
      mistakes: [],
      notes: `Auto-synced from ${BROKER_META[broker].name} (read-only API).`,
      tags: [`broker:${broker}`, syncTag],
      attachments: [],
      createdAt: now,
      updatedAt: now,
    };

    batch.set(ref, trade);
    existingKeys.add(syncTag);
    imported += 1;
    if (leg.exitPrice === null) openCount += 1;
    else closedCount += 1;
  }

  if (imported > 0) {
    await batch.commit();
  }

  await connRef.update({
    status: 'connected',
    lastSyncedAt: now,
    lastSyncCount: imported,
    lastSyncError: '',
    updatedAt: now,
  });

  return {
    broker,
    fillsFetched: fills.length,
    tradesImported: imported,
    tradesSkippedDuplicate: skipped,
    openTradesCreated: openCount,
    closedTradesCreated: closedCount,
    syncedAt: now,
  };
};
