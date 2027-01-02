import { Router } from 'express';
import {
  calculateTradePnL,
  tradeInputSchema,
  type Trade,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  COLLECTIONS,
  getOwnedTrade,
  getUserSettings,
  listUserTrades,
} from '../services/store.js';
import { evaluatePostTradeAlerts } from '../services/notificationService.js';

export const tradesRouter = Router();
tradesRouter.use(requireAuth);

const buildTradeRecord = async (
  userId: string,
  input: ReturnType<typeof tradeInputSchema.parse>,
  existingId?: string,
  existingCreatedAt?: string,
): Promise<Trade> => {
  const settings = await getUserSettings(userId);
  const brokerageConfig = {
    ...settings.defaultBrokerage,
    ...(settings.segmentBrokerageOverrides?.[input.segment] ?? {}),
  };

  const calc = calculateTradePnL({
    side: input.side,
    entryPrice: input.entryPrice,
    exitPrice: input.exitPrice ?? null,
    quantity: input.quantity,
    lotSize: input.lotSize,
    stopLoss: input.stopLoss ?? null,
    targetPrice: input.targetPrice ?? null,
    segment: input.segment,
    brokerage: input.brokerage,
    otherCharges: input.otherCharges,
    partialExits: input.partialExits,
    brokerageConfig,
    autoCalculateCharges: input.autoCalculateCharges,
  });

  const now = new Date().toISOString();
  const id = existingId ?? getDb().collection(COLLECTIONS.trades).doc().id;

  return {
    id,
    userId,
    tradeDate: input.tradeDate,
    entryTime: input.entryTime || '',
    exitTime: input.exitTime || '',
    instrument: input.instrument,
    symbol: input.symbol || input.instrument.toUpperCase().replace(/\s+/g, ''),
    exchange: input.exchange,
    segment: input.segment,
    strategy: input.strategy,
    side: input.side,
    entryPrice: input.entryPrice,
    exitPrice: calc.weightedExitPrice,
    quantity: input.quantity,
    lotSize: input.lotSize,
    ...(input.lots !== undefined ? { lots: input.lots } : {}),
    partialExits: input.partialExits ?? [],
    targetPrice: input.targetPrice ?? null,
    stopLoss: input.stopLoss ?? null,
    capitalUsed: calc.capitalUsed,
    grossPnL: calc.grossPnL,
    brokerage: calc.brokerage,
    otherCharges: calc.otherCharges,
    netPnL: calc.netPnL,
    returnPct: calc.returnPct,
    riskRewardRatio: calc.riskRewardRatio,
    plannedRiskAmount: calc.plannedRiskAmount,
    outcome: calc.outcome,
    entryReason: input.entryReason || '',
    exitReason: input.exitReason || '',
    marketConditions: input.marketConditions || '',
    tradeSetup: input.tradeSetup || '',
    mistakes: input.mistakes ?? [],
    lessonsLearned: input.lessonsLearned || '',
    emotionalState: input.emotionalState || '',
    ...(input.confidenceLevel !== undefined ? { confidenceLevel: input.confidenceLevel } : {}),
    notes: input.notes || '',
    tags: input.tags ?? [],
    attachments: input.attachments ?? [],
    ...(input.watchlistItemId ? { watchlistItemId: input.watchlistItemId } : {}),
    createdAt: existingCreatedAt ?? now,
    updatedAt: now,
  };
};

// GET /api/trades with search, filters, pagination
tradesRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const {
      from,
      to,
      search,
      outcome,
      segment,
      strategy,
      side,
      page = '1',
      limit = '50',
    } = req.query as Record<string, string | undefined>;

    let trades = await listUserTrades(userId, { from, to });

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      trades = trades.filter(
        (t) =>
          t.instrument.toLowerCase().includes(q) ||
          t.symbol.toLowerCase().includes(q) ||
          t.strategy.toLowerCase().includes(q) ||
          (t.notes ?? '').toLowerCase().includes(q) ||
          (t.tradeSetup ?? '').toLowerCase().includes(q),
      );
    }
    if (outcome && outcome !== 'all') {
      trades = trades.filter((t) => t.outcome === outcome);
    }
    if (segment && segment !== 'all') {
      trades = trades.filter((t) => t.segment === segment);
    }
    if (strategy && strategy !== 'all') {
      trades = trades.filter((t) => t.strategy === strategy);
    }
    if (side && side !== 'all') {
      trades = trades.filter((t) => t.side === side);
    }

    trades.sort((a, b) => {
      if (a.tradeDate !== b.tradeDate) return b.tradeDate.localeCompare(a.tradeDate);
      return b.createdAt.localeCompare(a.createdAt);
    });

    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageSize = Math.min(200, Math.max(1, Number.parseInt(limit, 10) || 50));
    const total = trades.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (pageNum - 1) * pageSize;
    const items = trades.slice(start, start + pageSize);

    res.json({
      trades: items,
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/trades/export/csv
tradesRouter.get('/export/csv', async (req, res, next) => {
  try {
    const { from, to } = req.query as Record<string, string | undefined>;
    const trades = await listUserTrades(req.user!.workspaceId, { from, to });

    const headers = [
      'Date',
      'Entry Time',
      'Exit Time',
      'Instrument',
      'Symbol',
      'Exchange',
      'Segment',
      'Strategy',
      'Side',
      'Entry Price',
      'Exit Price',
      'Quantity',
      'Lot Size',
      'Stop Loss',
      'Target',
      'Capital Used',
      'Gross P/L',
      'Brokerage',
      'Other Charges',
      'Net P/L',
      'Return %',
      'R:R',
      'Outcome',
      'Mistakes',
      'Emotional State',
      'Notes',
    ];

    const escape = (v: unknown) => {
      const s = String(v ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = trades.map((t) =>
      [
        t.tradeDate,
        t.entryTime ?? '',
        t.exitTime ?? '',
        t.instrument,
        t.symbol,
        t.exchange,
        t.segment,
        t.strategy,
        t.side,
        t.entryPrice,
        t.exitPrice ?? '',
        t.quantity,
        t.lotSize,
        t.stopLoss ?? '',
        t.targetPrice ?? '',
        t.capitalUsed,
        t.grossPnL,
        t.brokerage,
        t.otherCharges,
        t.netPnL,
        t.returnPct,
        t.riskRewardRatio ?? '',
        t.outcome,
        (t.mistakes ?? []).join('; '),
        t.emotionalState ?? '',
        t.notes ?? '',
      ]
        .map(escape)
        .join(','),
    );

    const csv = [headers.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="zahid-tradebook-trades.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// GET /api/trades/:id
tradesRouter.get('/:id', async (req, res, next) => {
  try {
    const trade = await getOwnedTrade(req.user!.workspaceId, req.params.id);
    if (!trade) {
      throw new AppError(404, 'TRADE_NOT_FOUND', 'Trade not found.');
    }
    res.json({ trade });
  } catch (err) {
    next(err);
  }
});

// POST /api/trades
tradesRouter.post(
  '/',
  requireWriteAccess,
  validateBody(tradeInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const trade = await buildTradeRecord(userId, req.body);
      await getDb().collection(COLLECTIONS.trades).doc(trade.id).set(trade);

      // If converted from watchlist item, mark it as Trade Taken
      if (trade.watchlistItemId) {
        const wRef = getDb().collection(COLLECTIONS.watchlists).doc(trade.watchlistItemId);
        const wSnap = await wRef.get();
        if (wSnap.exists && wSnap.data()?.userId === userId) {
          await wRef.update({
            status: 'Trade Taken',
            linkedTradeId: trade.id,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      // Trigger automation alerts asynchronously without blocking response
      void evaluatePostTradeAlerts(userId, trade);

      res.status(201).json({ trade });
    } catch (err) {
      next(err);
    }
  },
);

// PUT /api/trades/:id
tradesRouter.put(
  '/:id',
  requireWriteAccess,
  validateBody(tradeInputSchema),
  async (req, res, next) => {
    try {
      const existing = await getOwnedTrade(req.user!.workspaceId, req.params.id);
      if (!existing) {
        throw new AppError(404, 'TRADE_NOT_FOUND', 'Trade not found.');
      }

      const updated = await buildTradeRecord(
        req.user!.workspaceId,
        req.body,
        existing.id,
        existing.createdAt,
      );
      await getDb().collection(COLLECTIONS.trades).doc(existing.id).set(updated);
      res.json({ trade: updated });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/trades/:id/duplicate
tradesRouter.post('/:id/duplicate', requireWriteAccess, async (req, res, next) => {
  try {
    const existing = await getOwnedTrade(req.user!.workspaceId, req.params.id);
    if (!existing) {
      throw new AppError(404, 'TRADE_NOT_FOUND', 'Trade not found.');
    }

    const now = new Date().toISOString();
    const ref = getDb().collection(COLLECTIONS.trades).doc();
    const duplicate: Trade = {
      ...existing,
      id: ref.id,
      attachments: [],
      notes: existing.notes ? `${existing.notes} (Duplicated)` : 'Duplicated trade',
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(duplicate);
    res.status(201).json({ trade: duplicate });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/trades/:id
tradesRouter.delete('/:id', requireWriteAccess, async (req, res, next) => {
  try {
    const existing = await getOwnedTrade(req.user!.workspaceId, req.params.id);
    if (!existing) {
      throw new AppError(404, 'TRADE_NOT_FOUND', 'Trade not found.');
    }
    await getDb().collection(COLLECTIONS.trades).doc(existing.id).delete();
    res.json({ message: 'Trade deleted successfully.', id: existing.id });
  } catch (err) {
    next(err);
  }
});
