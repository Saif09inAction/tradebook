import { Router } from 'express';
import { settingsUpdateSchema, type UserSettings } from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { requireAuth, requireWriteAccess } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  COLLECTIONS,
  getUserSettings,
  listUserDailyJournals,
  listUserMistakes,
  listUserPsychologyLogs,
  listUserReports,
  listUserTrades,
  listUserWatchlist,
} from '../services/store.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/', async (req, res, next) => {
  try {
    const settings = await getUserSettings(req.user!.workspaceId);
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put(
  '/',
  requireWriteAccess,
  validateBody(settingsUpdateSchema),
  async (req, res, next) => {
    try {
      const current = await getUserSettings(req.user!.workspaceId);
      const updated: UserSettings = {
        ...current,
        ...req.body,
        defaultBrokerage: req.body.defaultBrokerage ?? current.defaultBrokerage,
        notifications: req.body.notifications ?? current.notifications,
        userId: req.user!.workspaceId,
        updatedAt: new Date().toISOString(),
      };
      await getDb().collection(COLLECTIONS.settings).doc(req.user!.workspaceId).set(updated);
      res.json({ settings: updated });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/settings/export — full personal JSON backup
settingsRouter.get('/export', async (req, res, next) => {
  try {
    const userId = req.user!.workspaceId;
    const [settings, trades, dailyJournals, watchlists, mistakes, psychologyLogs, reports] =
      await Promise.all([
        getUserSettings(userId),
        listUserTrades(userId),
        listUserDailyJournals(userId),
        listUserWatchlist(userId),
        listUserMistakes(userId),
        listUserPsychologyLogs(userId),
        listUserReports(userId),
      ]);

    const backup = {
      exportedAt: new Date().toISOString(),
      app: 'Trade Book',
      version: '1.0.0',
      userId,
      settings,
      trades,
      dailyJournals,
      watchlists,
      mistakes,
      psychologyLogs,
      reports,
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="zahid-tradebook-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    next(err);
  }
});
