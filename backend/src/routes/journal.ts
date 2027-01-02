import { Router } from 'express';
import {
  calculateDashboardMetrics,
  dailyJournalInputSchema,
  type DailyJournal,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  COLLECTIONS,
  getUserSettings,
  listUserDailyJournals,
  listUserTrades,
} from '../services/store.js';

export const journalRouter = Router();
journalRouter.use(requireAuth);

const getDayOfWeek = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    dt.getUTCDay()
  ];
};

// GET /api/journal — list recent journal entries
journalRouter.get('/', async (req, res, next) => {
  try {
    const journals = await listUserDailyJournals(req.user!.workspaceId);
    res.json({ journals });
  } catch (err) {
    next(err);
  }
});

// GET /api/journal/:date — full daily journal + live trade summary for that day
journalRouter.get('/:date', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const date = req.params.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'INVALID_DATE', message: 'Use YYYY-MM-DD format.' });
      return;
    }

    const docId = `${userId}_${date}`;
    const [snap, settings, allTrades] = await Promise.all([
      getDb().collection(COLLECTIONS.dailyJournals).doc(docId).get(),
      getUserSettings(userId),
      listUserTrades(userId, { to: date }),
    ]);

    const priorNetPnL = allTrades
      .filter((t) => t.tradeDate < date && t.outcome !== 'Open')
      .reduce((s, t) => s + t.netPnL, 0);
    const dayTrades = allTrades.filter((t) => t.tradeDate === date);
    const computedStartingBalance = settings.startingCapital + priorNetPnL;
    const metrics = calculateDashboardMetrics(dayTrades, computedStartingBalance);

    const existing = snap.exists ? (snap.data() as DailyJournal) : null;
    const journal: DailyJournal = existing ?? {
      id: docId,
      userId,
      date,
      dayOfWeek: getDayOfWeek(date),
      startingBalance: computedStartingBalance,
      marketOpeningNotes: '',
      tradingGoal: '',
      dailyRiskLimit: settings.dailyRiskLimit,
      watchlistItems: [],
      marketMovement: '',
      mistakesSummary: '',
      riskRewardNotes: '',
      whatWentRight: '',
      whatWentWrong: '',
      whatDidILearn: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    res.json({
      journal: {
        ...journal,
        dayOfWeek: getDayOfWeek(date),
        startingBalance: existing?.startingBalance || computedStartingBalance,
        closingBalance: metrics.currentBalance,
        totalProfit: metrics.totalProfit,
        totalLoss: metrics.totalLoss,
        netPnL: metrics.netPnL,
        totalBrokerage: metrics.totalCharges,
        tradeCount: dayTrades.length,
      },
      trades: dayTrades,
      metrics,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/journal/:date — save daily journal independently of trades
journalRouter.put(
  '/:date',
  requireWriteAccess,
  validateBody(dailyJournalInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const date = req.params.date;
      if (req.body.date !== date) {
        res.status(400).json({ error: 'DATE_MISMATCH', message: 'Route date and payload date must match.' });
        return;
      }

      const docId = `${userId}_${date}`;
      const ref = getDb().collection(COLLECTIONS.dailyJournals).doc(docId);
      const existingSnap = await ref.get();
      const now = new Date().toISOString();

      const dayTrades = await listUserTrades(userId, { from: date, to: date });
      const metrics = calculateDashboardMetrics(dayTrades, req.body.startingBalance);

      const journal: DailyJournal = {
        id: docId,
        userId,
        date,
        dayOfWeek: getDayOfWeek(date),
        startingBalance: req.body.startingBalance,
        marketOpeningNotes: req.body.marketOpeningNotes,
        tradingGoal: req.body.tradingGoal,
        dailyRiskLimit: req.body.dailyRiskLimit,
        watchlistItems: req.body.watchlistItems,
        marketMovement: req.body.marketMovement,
        mistakesSummary: req.body.mistakesSummary,
        riskRewardNotes: req.body.riskRewardNotes,
        whatWentRight: req.body.whatWentRight,
        whatWentWrong: req.body.whatWentWrong,
        whatDidILearn: req.body.whatDidILearn,
        closingBalance: metrics.currentBalance,
        totalProfit: metrics.totalProfit,
        totalLoss: metrics.totalLoss,
        netPnL: metrics.netPnL,
        totalBrokerage: metrics.totalCharges,
        tradeCount: dayTrades.length,
        createdAt: existingSnap.exists ? (existingSnap.data() as DailyJournal).createdAt : now,
        updatedAt: now,
      };

      await ref.set(journal);
      res.json({ journal });
    } catch (err) {
      next(err);
    }
  },
);
