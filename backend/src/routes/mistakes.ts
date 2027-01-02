import { Router } from 'express';
import {
  analyzeMistakes,
  mistakeLogInputSchema,
  type MistakeLog,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { COLLECTIONS, listUserMistakes, listUserTrades } from '../services/store.js';

export const mistakesRouter = Router();
mistakesRouter.use(requireAuth);

mistakesRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const [logs, trades] = await Promise.all([
      listUserMistakes(userId),
      listUserTrades(userId),
    ]);
    const analytics = analyzeMistakes(logs, trades);
    res.json({ logs, analytics });
  } catch (err) {
    next(err);
  }
});

mistakesRouter.post(
  '/',
  requireWriteAccess,
  validateBody(mistakeLogInputSchema),
  async (req, res, next) => {
    try {
      const now = new Date().toISOString();
      const ref = getDb().collection(COLLECTIONS.mistakes).doc();
      const log: MistakeLog = {
        id: ref.id,
        userId: req.user!.workspaceId,
        date: req.body.date,
        ...(req.body.tradeId ? { tradeId: req.body.tradeId } : {}),
        instrument: req.body.instrument || '',
        mistakeType: req.body.mistakeType,
        severity: req.body.severity,
        financialImpact: req.body.financialImpact,
        description: req.body.description || '',
        correctiveAction: req.body.correctiveAction || '',
        createdAt: now,
        updatedAt: now,
      };
      await ref.set(log);
      res.status(201).json({ log });
    } catch (err) {
      next(err);
    }
  },
);

mistakesRouter.delete('/:id', requireWriteAccess, async (req, res, next) => {
  try {
    const ref = getDb().collection(COLLECTIONS.mistakes).doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
      throw new AppError(404, 'MISTAKE_NOT_FOUND', 'Mistake record not found.');
    }
    await ref.delete();
    res.json({ message: 'Mistake log deleted.', id: req.params.id });
  } catch (err) {
    next(err);
  }
});
