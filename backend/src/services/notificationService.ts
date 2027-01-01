import { formatMoney, type AppNotification, type Trade } from '@tradebook/shared';
import { getDb } from '../config/firebase.js';
import { COLLECTIONS, getUserSettings, listUserTrades } from './store.js';

export const createNotification = async (
  payload: Omit<AppNotification, 'id' | 'createdAt' | 'read'>,
): Promise<AppNotification> => {
  const ref = getDb().collection(COLLECTIONS.notifications).doc();
  const doc: AppNotification = {
    id: ref.id,
    ...payload,
    read: false,
    createdAt: new Date().toISOString(),
  };
  await ref.set(doc);
  return doc;
};

/**
 * Evaluates post-trade automation triggers strictly against the user's own rules & data.
 */
export const evaluatePostTradeAlerts = async (userId: string, trade: Trade): Promise<void> => {
  try {
    const settings = await getUserSettings(userId);
    const dayTrades = await listUserTrades(userId, {
      from: trade.tradeDate,
      to: trade.tradeDate,
    });

    const dayClosed = dayTrades.filter((t) => t.outcome !== 'Open');
    const dayNetPnL = dayClosed.reduce((sum, t) => sum + t.netPnL, 0);

    // 1. Daily loss limit alert
    if (
      settings.notifications.dailyLossLimitAlert &&
      settings.dailyRiskLimit > 0 &&
      dayNetPnL <= -Math.abs(settings.dailyRiskLimit)
    ) {
      await createNotification({
        userId,
        type: 'daily_loss_limit',
        severity: 'danger',
        title: 'Daily Loss Limit Reached',
        message: `Your net P/L on ${trade.tradeDate} is ${formatMoney(dayNetPnL, settings.currency)}, which breaches your daily risk limit of ${formatMoney(settings.dailyRiskLimit, settings.currency)}. Consider stopping for the day.`,
        link: `/journal?date=${trade.tradeDate}`,
      });
    }

    // 2. Overtrading alert
    if (
      settings.notifications.overtradingAlert &&
      dayTrades.length > settings.maxTradesPerDay &&
      dayTrades.length === settings.maxTradesPerDay + 1
    ) {
      await createNotification({
        userId,
        type: 'overtrading',
        severity: 'warning',
        title: 'Overtrading Warning',
        message: `You have logged ${dayTrades.length} trades on ${trade.tradeDate}, exceeding your limit of ${settings.maxTradesPerDay} trades/day.`,
        link: '/analytics',
      });
    }

    // 3. Repeated mistake alert (same mistake 3+ times in recent 20 trades)
    if (settings.notifications.repeatedMistakeAlert && trade.mistakes.length > 0) {
      const recent = await listUserTrades(userId, { limit: 20 });
      for (const m of trade.mistakes) {
        const count = recent.filter((t) => t.mistakes?.includes(m)).length;
        if (count === 3) {
          await createNotification({
            userId,
            type: 'repeated_mistake',
            severity: 'warning',
            title: 'Repeated Mistake Detected',
            message: `"${m}" has occurred ${count} times in your last 20 trades. Review your Mistake Tracker to break this habit.`,
            link: '/mistakes',
          });
        }
      }
    }
  } catch (err) {
    // Do not fail trade creation if notification check hits a transient error
    console.warn('[Notification trigger error]', err);
  }
};
