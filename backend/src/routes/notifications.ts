import { Router } from 'express';
import { getDb } from '../config/firebase.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { COLLECTIONS, listUserNotifications } from '../services/store.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const notifications = await listUserNotifications(req.user!.workspaceId);
    const unreadCount = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const ref = getDb().collection(COLLECTIONS.notifications).doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.userId !== req.user!.workspaceId) {
      throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
    }
    await ref.update({ read: true });
    res.json({ message: 'Marked as read.' });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    const snap = await getDb()
      .collection(COLLECTIONS.notifications)
      .where('userId', '==', req.user!.workspaceId)
      .where('read', '==', false)
      .get();

    const batch = getDb().batch();
    for (const d of snap.docs) {
      batch.update(d.ref, { read: true });
    }
    await batch.commit();
    res.json({ message: 'All notifications marked as read.', updated: snap.size });
  } catch (err) {
    next(err);
  }
});
