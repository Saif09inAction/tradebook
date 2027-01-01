import {
  DEFAULT_BROKERAGE_CONFIG,
  DEFAULT_STRATEGIES,
  type AppNotification,
  type DailyJournal,
  type GeneratedReport,
  type MistakeLog,
  type PsychologyLog,
  type Trade,
  type UserProfile,
  type UserSettings,
  type WatchlistItem,
} from '@tradebook/shared';
import { getDb } from '../config/firebase.js';

export const COLLECTIONS = {
  users: 'users',
  authCredentials: 'authCredentials', // Server-only password hashes (never readable by clients)
  passwordResets: 'passwordResets',   // Server-only hashed reset tokens
  trades: 'trades',
  dailyJournals: 'dailyJournals',
  watchlists: 'watchlists',
  mistakes: 'mistakes',
  psychologyLogs: 'psychologyLogs',
  reports: 'reports',
  notifications: 'notifications',
  settings: 'settings',
} as const;

export const defaultUserSettings = (userId: string): UserSettings => ({
  userId,
  startingCapital: 0,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  dailyRiskLimit: 2000,
  dailyProfitTarget: 5000,
  maxTradesPerDay: 6,
  defaultExchange: 'NSE',
  defaultSegment: 'Intraday',
  defaultBrokerage: { ...DEFAULT_BROKERAGE_CONFIG },
  strategies: [...DEFAULT_STRATEGIES],
  notifications: {
    dailySummary: true,
    weeklySummary: true,
    monthlySummary: true,
    dailyLossLimitAlert: true,
    missingJournalReminder: true,
    repeatedMistakeAlert: true,
    overtradingAlert: true,
    emailChannelEnabled: false,
    whatsappChannelEnabled: false,
    telegramChannelEnabled: false,
  },
  updatedAt: new Date().toISOString(),
});

export const getUserSettings = async (userId: string): Promise<UserSettings> => {
  const ref = getDb().collection(COLLECTIONS.settings).doc(userId);
  const snap = await ref.get();
  if (!snap.exists) {
    const defaults = defaultUserSettings(userId);
    await ref.set(defaults);
    return defaults;
  }
  return { ...defaultUserSettings(userId), ...(snap.data() as Partial<UserSettings>), userId };
};

export const listUserTrades = async (
  userId: string,
  options?: { from?: string; to?: string; limit?: number },
): Promise<Trade[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.trades)
    .where('userId', '==', userId)
    .get();

  let trades = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Trade, 'id'>) }))
    .sort((a, b) => {
      if (a.tradeDate !== b.tradeDate) return b.tradeDate.localeCompare(a.tradeDate);
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    });

  if (options?.from) {
    trades = trades.filter((t) => t.tradeDate >= options.from!);
  }
  if (options?.to) {
    trades = trades.filter((t) => t.tradeDate <= options.to!);
  }
  if (options?.limit) {
    trades = trades.slice(0, options.limit);
  }

  return trades;
};

export const getOwnedTrade = async (userId: string, tradeId: string): Promise<Trade | null> => {
  const snap = await getDb().collection(COLLECTIONS.trades).doc(tradeId).get();
  if (!snap.exists) return null;
  const data = snap.data() as Omit<Trade, 'id'>;
  if (data.userId !== userId) return null;
  return { id: snap.id, ...data };
};

export const listUserWatchlist = async (userId: string): Promise<WatchlistItem[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.watchlists)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<WatchlistItem, 'id'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const listUserMistakes = async (userId: string): Promise<MistakeLog[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.mistakes)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<MistakeLog, 'id'>) }))
    .sort((a, b) => b.date.localeCompare(a.date));
};

export const listUserPsychologyLogs = async (userId: string): Promise<PsychologyLog[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.psychologyLogs)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PsychologyLog, 'id'>) }))
    .sort((a, b) => b.date.localeCompare(a.date));
};

export const listUserDailyJournals = async (userId: string): Promise<DailyJournal[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.dailyJournals)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<DailyJournal, 'id'>) }))
    .sort((a, b) => b.date.localeCompare(a.date));
};

export const listUserReports = async (userId: string): Promise<GeneratedReport[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.reports)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<GeneratedReport, 'id'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

export const listUserNotifications = async (
  userId: string,
  limit = 50,
): Promise<AppNotification[]> => {
  const snap = await getDb()
    .collection(COLLECTIONS.notifications)
    .where('userId', '==', userId)
    .get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
};

export const getUserProfileByPhone = async (phone: string): Promise<UserProfile | null> => {
  const snap = await getDb()
    .collection(COLLECTIONS.users)
    .where('phone', '==', phone)
    .limit(1)
    .get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { uid: doc.id, ...(doc.data() as Omit<UserProfile, 'uid'>) };
};
