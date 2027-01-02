import { Router } from 'express';
import {
  answerInsightQuestion,
  buildBehavioralBreakdown,
  buildEquityCurve,
  buildMonthlyPnL,
  buildProfitDistribution,
  calculateDashboardMetrics,
  detectBehavioralPatterns,
  insightQuerySchema,
} from '@tradebook/shared';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  getUserSettings,
  listUserDailyJournals,
  listUserMistakes,
  listUserTrades,
} from '../services/store.js';
import { enhanceInsightWithGemini } from '../services/geminiService.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

// GET /api/analytics/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD
analyticsRouter.get('/dashboard', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const { from, to } = req.query as Record<string, string | undefined>;
    const [settings, allTrades] = await Promise.all([
      getUserSettings(userId),
      listUserTrades(userId),
    ]);

    const filtered = allTrades.filter((t) => {
      if (from && t.tradeDate < from) return false;
      if (to && t.tradeDate > to) return false;
      return true;
    });

    // Compute starting balance for the selected window (including prior realized P/L)
    const priorNetPnL = from
      ? allTrades
          .filter((t) => t.tradeDate < from && t.outcome !== 'Open')
          .reduce((s, t) => s + t.netPnL, 0)
      : 0;
    const windowStartCapital = settings.startingCapital + priorNetPnL;

    const metrics = calculateDashboardMetrics(filtered, windowStartCapital);
    const overallMetrics = calculateDashboardMetrics(allTrades, settings.startingCapital);
    const equityCurve = buildEquityCurve(filtered, windowStartCapital);
    const monthlyPnL = buildMonthlyPnL(filtered);
    const profitDistribution = buildProfitDistribution(filtered);
    const breakdown = buildBehavioralBreakdown(filtered);
    const patterns = detectBehavioralPatterns(filtered, settings.maxTradesPerDay);

    res.json({
      metrics,
      currentAccountBalance: overallMetrics.currentBalance,
      startingCapital: settings.startingCapital,
      currency: settings.currency,
      equityCurve,
      monthlyPnL,
      profitDistribution,
      breakdown,
      patterns,
      hasAnyTrades: allTrades.length > 0,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/calendar?year=2026&month=1
analyticsRouter.get('/calendar', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const now = new Date();
    const year = Number.parseInt(String(req.query.year ?? now.getUTCFullYear()), 10);
    const month = Number.parseInt(String(req.query.month ?? now.getUTCMonth() + 1), 10);
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;
    const from = `${monthStr}-01`;
    const to = `${monthStr}-31`;

    const [trades, journals, settings] = await Promise.all([
      listUserTrades(userId, { from, to }),
      listUserDailyJournals(userId),
      getUserSettings(userId),
    ]);

    const journalMap = new Map(
      journals.filter((j) => j.date.startsWith(monthStr)).map((j) => [j.date, j]),
    );

    const dayMap = new Map<
      string,
      {
        date: string;
        tradesCount: number;
        totalProfit: number;
        totalLoss: number;
        netPnL: number;
        brokerage: number;
        mistakes: string[];
        hasNotes: boolean;
        trades: typeof trades;
      }
    >();

    for (const t of trades) {
      const existing = dayMap.get(t.tradeDate) ?? {
        date: t.tradeDate,
        tradesCount: 0,
        totalProfit: 0,
        totalLoss: 0,
        netPnL: 0,
        brokerage: 0,
        mistakes: [],
        hasNotes: journalMap.has(t.tradeDate),
        trades: [],
      };
      existing.tradesCount += 1;
      if (t.outcome !== 'Open') {
        if (t.netPnL > 0) existing.totalProfit += t.netPnL;
        else if (t.netPnL < 0) existing.totalLoss += Math.abs(t.netPnL);
        existing.netPnL += t.netPnL;
      }
      existing.brokerage += t.brokerage + t.otherCharges;
      for (const m of t.mistakes ?? []) {
        if (!existing.mistakes.includes(m)) existing.mistakes.push(m);
      }
      existing.trades.push(t);
      dayMap.set(t.tradeDate, existing);
    }

    // Include journal-only dates
    for (const [date, j] of journalMap.entries()) {
      if (!dayMap.has(date)) {
        dayMap.set(date, {
          date,
          tradesCount: 0,
          totalProfit: 0,
          totalLoss: 0,
          netPnL: 0,
          brokerage: 0,
          mistakes: [],
          hasNotes: Boolean(
            j.marketOpeningNotes || j.whatDidILearn || j.whatWentRight || j.whatWentWrong,
          ),
          trades: [],
        });
      }
    }

    const monthlyMetrics = calculateDashboardMetrics(trades, settings.startingCapital);
    const days = Array.from(dayMap.values()).map((d) => ({
      ...d,
      totalProfit: Math.round(d.totalProfit * 100) / 100,
      totalLoss: Math.round(d.totalLoss * 100) / 100,
      netPnL: Math.round(d.netPnL * 100) / 100,
      brokerage: Math.round(d.brokerage * 100) / 100,
      journalNotes: journalMap.get(d.date) ?? null,
    }));

    const profitableDays = days.filter((d) => d.tradesCount > 0 && d.netPnL > 0).length;
    const losingDays = days.filter((d) => d.tradesCount > 0 && d.netPnL < 0).length;

    res.json({
      year,
      month,
      days,
      summary: {
        netPnL: monthlyMetrics.netPnL,
        totalTrades: monthlyMetrics.totalTrades,
        winRate: monthlyMetrics.winRate,
        totalProfit: monthlyMetrics.totalProfit,
        totalLoss: monthlyMetrics.totalLoss,
        totalCharges: monthlyMetrics.totalCharges,
        profitableDays,
        losingDays,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/analytics/insights — Deterministic "Zahid's Trading Insights" Q&A
analyticsRouter.post(
  '/insights',
  validateBody(insightQuerySchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const [settings, trades, mistakes] = await Promise.all([
        getUserSettings(userId),
        listUserTrades(userId),
        listUserMistakes(userId),
      ]);

      const baseAnswer = answerInsightQuestion({
        question: req.body.question,
        trades,
        mistakeLogs: mistakes,
        startingCapital: settings.startingCapital,
        currency: settings.currency,
        maxTradesPerDay: settings.maxTradesPerDay,
      });

      const answer = await enhanceInsightWithGemini({
        question: req.body.question,
        baseAnswer,
        trades,
        mistakeLogs: mistakes,
        startingCapital: settings.startingCapital,
        currency: settings.currency,
        maxTradesPerDay: settings.maxTradesPerDay,
      });

      res.json({ insight: answer });
    } catch (err) {
      next(err);
    }
  },
);
