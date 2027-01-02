import { Router } from 'express';
import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns';
import {
  generatePerformanceReport,
  reportRequestSchema,
  type ReportType,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  COLLECTIONS,
  getUserSettings,
  listUserMistakes,
  listUserReports,
  listUserTrades,
} from '../services/store.js';
import { enhanceReportFeedbackWithGemini } from '../services/geminiService.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

const resolvePeriod = (type: ReportType, dateStr: string) => {
  const dt = parseISO(dateStr);
  if (type === 'daily') {
    return { start: dateStr, end: dateStr };
  }
  if (type === 'weekly') {
    return {
      start: format(startOfWeek(dt, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      end: format(endOfWeek(dt, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
    };
  }
  if (type === 'monthly') {
    return {
      start: format(startOfMonth(dt), 'yyyy-MM-dd'),
      end: format(endOfMonth(dt), 'yyyy-MM-dd'),
    };
  }
  return {
    start: format(startOfYear(dt), 'yyyy-MM-dd'),
    end: format(endOfYear(dt), 'yyyy-MM-dd'),
  };
};

reportsRouter.get('/', async (req, res, next) => {
  try {
    const reports = await listUserReports(req.user!.workspaceId);
    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post(
  '/generate',
  requireWriteAccess,
  validateBody(reportRequestSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.workspaceId;
      const { type, date } = req.body as { type: ReportType; date: string };
      const { start, end } = resolvePeriod(type, date);

      const [settings, allTrades, mistakes] = await Promise.all([
        getUserSettings(userId),
        listUserTrades(userId),
        listUserMistakes(userId),
      ]);

      const report = generatePerformanceReport({
        userId,
        traderName: req.user!.displayName,
        type,
        periodStart: start,
        periodEnd: end,
        allTrades,
        mistakeLogs: mistakes,
        startingCapital: settings.startingCapital,
        currency: settings.currency,
        maxTradesPerDay: settings.maxTradesPerDay,
      });

      const aiNotes = await enhanceReportFeedbackWithGemini(report, settings.currency);
      const docId = `${userId}_${report.id}`;
      const saved = {
        ...report,
        id: docId,
        feedback: aiNotes ? [...report.feedback, ...aiNotes] : report.feedback,
      };
      await getDb().collection(COLLECTIONS.reports).doc(docId).set(saved);

      res.status(201).json({ report: saved });
    } catch (err) {
      next(err);
    }
  },
);

reportsRouter.delete('/:id', requireWriteAccess, async (req, res, next) => {
  try {
    const ref = getDb().collection(COLLECTIONS.reports).doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found.');
    }
    await ref.delete();
    res.json({ message: 'Report deleted.', id: req.params.id });
  } catch (err) {
    next(err);
  }
});
