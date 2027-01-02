import { Router } from 'express';
import {
  buildPsychologyReport,
  psychologyLogInputSchema,
  type PsychologyLog,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import { COLLECTIONS, listUserPsychologyLogs, listUserTrades } from '../services/store.js';

export const psychologyRouter = Router();
psychologyRouter.use(requireAuth);

psychologyRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const [logs, trades] = await Promise.all([
      listUserPsychologyLogs(userId),
      listUserTrades(userId),
    ]);
    const report = buildPsychologyReport(logs, trades);
    res.json({ logs, report });
  } catch (err) {
    next(err);
  }
});

psychologyRouter.post(
  '/',
  requireWriteAccess,
  validateBody(psychologyLogInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const docId = `${userId}_${req.body.date}`;
      const ref = getDb().collection(COLLECTIONS.psychologyLogs).doc(docId);
      const existingSnap = await ref.get();
      const now = new Date().toISOString();

      const log: PsychologyLog = {
        id: docId,
        userId,
        date: req.body.date,
        preFeeling: req.body.preFeeling,
        confidenceLevel: req.body.confidenceLevel,
        emotionallyReady: req.body.emotionallyReady,
        tradingObjective: req.body.tradingObjective,
        sleepQuality: req.body.sleepQuality,
        stressLevel: req.body.stressLevel,
        followedStrategy: req.body.followedStrategy,
        tradedEmotionally: req.body.tradedEmotionally,
        followedRiskManagement: req.body.followedRiskManagement,
        satisfiedWithDecisions: req.body.satisfiedWithDecisions,
        impulsiveTradeCount: req.body.impulsiveTradeCount,
        revengeTradeCount: req.body.revengeTradeCount,
        fearLevel: req.body.fearLevel,
        greedLevel: req.body.greedLevel,
        notes: req.body.notes,
        createdAt: existingSnap.exists ? (existingSnap.data() as PsychologyLog).createdAt : now,
        updatedAt: now,
      };
      await ref.set(log);
      res.status(201).json({ log });
    } catch (err) {
      next(err);
    }
  },
);

psychologyRouter.delete('/:id', requireWriteAccess, async (req, res, next) => {
  try {
    const ref = getDb().collection(COLLECTIONS.psychologyLogs).doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
      throw new AppError(404, 'PSYCHOLOGY_LOG_NOT_FOUND', 'Psychology log not found.');
    }
    await ref.delete();
    res.json({ message: 'Psychology log deleted.', id: req.params.id });
  } catch (err) {
    next(err);
  }
});
