import { Router } from 'express';
import {
  calculateRiskReward,
  watchlistInputSchema,
  type WatchlistItem,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { COLLECTIONS, listUserWatchlist } from '../services/store.js';

export const watchlistRouter = Router();
watchlistRouter.use(requireAuth);

watchlistRouter.get('/', async (req, res, next) => {
  try {
    const items = await listUserWatchlist(req.user!.workspaceId);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

watchlistRouter.post(
  '/',
  requireWriteAccess,
  validateBody(watchlistInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const now = new Date().toISOString();
      const ref = getDb().collection(COLLECTIONS.watchlists).doc();
      const rr = req.body.plannedEntry
        ? calculateRiskReward(
            req.body.side,
            req.body.plannedEntry,
            req.body.target,
            req.body.stopLoss,
          )
        : null;

      const item: WatchlistItem = {
        id: ref.id,
        userId,
        instrument: req.body.instrument,
        symbol: req.body.symbol || req.body.instrument.toUpperCase().replace(/\s+/g, ''),
        exchange: req.body.exchange,
        segment: req.body.segment,
        side: req.body.side,
        plannedEntry: req.body.plannedEntry ?? null,
        target: req.body.target ?? null,
        stopLoss: req.body.stopLoss ?? null,
        riskReward: rr,
        tradingSetup: req.body.tradingSetup || '',
        notes: req.body.notes || '',
        status: req.body.status,
        createdAt: now,
        updatedAt: now,
      };
      await ref.set(item);
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  },
);

watchlistRouter.put(
  '/:id',
  requireWriteAccess,
  validateBody(watchlistInputSchema),
  async (req, res, next) => {
    try {
      const ref = getDb().collection(COLLECTIONS.watchlists).doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
        throw new AppError(404, 'WATCHLIST_NOT_FOUND', 'Watchlist item not found.');
      }

      const existing = snap.data() as WatchlistItem;
      const rr = req.body.plannedEntry
        ? calculateRiskReward(
            req.body.side,
            req.body.plannedEntry,
            req.body.target,
            req.body.stopLoss,
          )
        : null;

      const item: WatchlistItem = {
        ...existing,
        id: snap.id,
        instrument: req.body.instrument,
        symbol: req.body.symbol || req.body.instrument.toUpperCase().replace(/\s+/g, ''),
        exchange: req.body.exchange,
        segment: req.body.segment,
        side: req.body.side,
        plannedEntry: req.body.plannedEntry ?? null,
        target: req.body.target ?? null,
        stopLoss: req.body.stopLoss ?? null,
        riskReward: rr,
        tradingSetup: req.body.tradingSetup || '',
        notes: req.body.notes || '',
        status: req.body.status,
        updatedAt: new Date().toISOString(),
      };
      await ref.set(item);
      res.json({ item });
    } catch (err) {
      next(err);
    }
  },
);

watchlistRouter.delete('/:id', requireWriteAccess, async (req, res, next) => {
  try {
    const ref = getDb().collection(COLLECTIONS.watchlists).doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
      throw new AppError(404, 'WATCHLIST_NOT_FOUND', 'Watchlist item not found.');
    }
    await ref.delete();
    res.json({ message: 'Watchlist item deleted.', id: req.params.id });
  } catch (err) {
    next(err);
  }
});
