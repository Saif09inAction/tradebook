import { z } from 'zod';
import {
  BrokerageConfig,
  Exchange,
  TradeSegment,
  TradeSide,
  WatchlistStatus,
} from './types.js';

export const normalizePhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '');
  // Normalize 12-digit Indian numbers starting with 91 to 10-digit local format for consistency
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
};

export const phoneSchema = z
  .string()
  .trim()
  .min(8, 'Enter a valid mobile number')
  .max(16, 'Enter a valid mobile number')
  .transform(normalizePhone)
  .refine((val) => /^\d{8,15}$/.test(val), 'Mobile number must contain 8 to 15 digits');

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(4, 'Password is required').max(128),
  rememberMe: z.boolean().optional().default(true),
});

export const signupSchema = z.object({
  displayName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  phone: phoneSchema,
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  rememberMe: z.boolean().optional().default(true),
});

export const forgotPasswordSchema = z.object({
  phone: phoneSchema,
});

export const resetPasswordSchema = z.object({
  phone: phoneSchema,
  token: z.string().trim().min(6, 'Reset code is required').max(128),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

export const changePhoneSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPhone: phoneSchema,
});

export const createUserSchema = z.object({
  phone: phoneSchema,
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().optional().or(z.literal('')),
  password: z.string().min(6).max(128),
  role: z.enum(['owner', 'admin', 'trader', 'viewer']).default('trader'),
});

export const updateUserAdminSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  role: z.enum(['owner', 'admin', 'trader', 'viewer']).optional(),
  status: z.enum(['active', 'disabled', 'invited']).optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

export const partialExitSchema = z.object({
  id: z.string().min(1),
  price: z.coerce.number().positive('Exit price must be positive'),
  quantity: z.coerce.number().positive('Quantity must be positive'),
  time: z.string().optional(),
  charges: z.coerce.number().min(0).optional(),
  notes: z.string().max(300).optional(),
});

export const attachmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  category: z.enum(['before', 'after', 'chart', 'document']),
  url: z.string().url(),
  storagePath: z.string().min(1),
  contentType: z.string().min(1),
  size: z.number().min(0),
  uploadedAt: z.string(),
});

export const EXCHANGE_OPTIONS: Exchange[] = [
  'NSE',
  'BSE',
  'NFO',
  'MCX',
  'BFO',
  'CDS',
  'NASDAQ',
  'NYSE',
  'CRYPTO',
  'FOREX',
  'OTHER',
];

export const SEGMENT_OPTIONS: TradeSegment[] = [
  'Intraday',
  'Swing Trading',
  'Scalping',
  'Options',
  'Futures',
  'Equity',
  'Other',
];

export const SIDE_OPTIONS: TradeSide[] = ['BUY', 'SELL'];

export const WATCHLIST_STATUS_OPTIONS: WatchlistStatus[] = [
  'Watching',
  'Setup Ready',
  'Trade Taken',
  'Cancelled',
];

export const DEFAULT_STRATEGIES = [
  'Breakout',
  'Pullback',
  'VWAP Reclaim',
  'ORB (Opening Range)',
  'Support / Resistance',
  'Price Action',
  'Moving Average Crossover',
  'Scalp Momentum',
  'Reversal',
  'Swing Trend',
  'Option Buying Momentum',
  'Other',
];

export const DEFAULT_BROKERAGE_CONFIG: BrokerageConfig = {
  mode: 'flat_per_order',
  flatPerOrder: 20,
  percentageRate: 0.03,
  perLotFee: 20,
  sttRatePct: 0.025,
  exchangeChargePct: 0.00325,
  sebiChargePct: 0.0001,
  gstPct: 18,
  stampDutyPct: 0.003,
  autoCalculate: false,
};

export const tradeInputSchema = z.object({
  tradeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  entryTime: z.string().max(10).optional().default(''),
  exitTime: z.string().max(10).optional().default(''),
  instrument: z.string().trim().min(1, 'Instrument name is required').max(120),
  symbol: z.string().trim().max(60).optional().default(''),
  exchange: z.enum([
    'NSE',
    'BSE',
    'MCX',
    'NFO',
    'BFO',
    'CDS',
    'NASDAQ',
    'NYSE',
    'CRYPTO',
    'FOREX',
    'OTHER',
  ]).default('NSE'),
  segment: z.enum([
    'Intraday',
    'Swing Trading',
    'Scalping',
    'Options',
    'Futures',
    'Equity',
    'Other',
  ]).default('Intraday'),
  strategy: z.string().trim().max(80).default('Price Action'),
  side: z.enum(['BUY', 'SELL']).default('BUY'),
  entryPrice: z.coerce.number().positive('Entry price must be greater than 0'),
  exitPrice: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  lotSize: z.coerce.number().positive('Lot size must be greater than 0').default(1),
  lots: z.coerce.number().positive().optional(),
  partialExits: z.array(partialExitSchema).optional().default([]),
  targetPrice: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  stopLoss: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  brokerage: z.coerce.number().min(0, 'Brokerage cannot be negative').default(0),
  otherCharges: z.coerce.number().min(0, 'Other charges cannot be negative').default(0),
  autoCalculateCharges: z.boolean().optional().default(false),
  entryReason: z.string().max(1000).optional().default(''),
  exitReason: z.string().max(1000).optional().default(''),
  marketConditions: z.string().max(100).optional().default(''),
  tradeSetup: z.string().max(200).optional().default(''),
  mistakes: z.array(z.string().max(100)).optional().default([]),
  lessonsLearned: z.string().max(1000).optional().default(''),
  emotionalState: z.string().max(80).optional().default(''),
  confidenceLevel: z.coerce.number().min(1).max(10).optional(),
  notes: z.string().max(3000).optional().default(''),
  tags: z.array(z.string().max(40)).optional().default([]),
  attachments: z.array(attachmentSchema).optional().default([]),
  watchlistItemId: z.string().optional(),
});

export const dailyJournalInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startingBalance: z.coerce.number().min(0).default(0),
  marketOpeningNotes: z.string().max(4000).default(''),
  tradingGoal: z.string().max(1000).default(''),
  dailyRiskLimit: z.coerce.number().min(0).default(0),
  watchlistItems: z
    .array(
      z.object({
        id: z.string().min(1),
        instrument: z.string().trim().min(1).max(100),
        plannedEntry: z.union([z.coerce.number().positive(), z.null()]).default(null),
        target: z.union([z.coerce.number().positive(), z.null()]).default(null),
        stopLoss: z.union([z.coerce.number().positive(), z.null()]).default(null),
        reason: z.string().max(500).default(''),
      }),
    )
    .default([]),
  marketMovement: z.string().max(3000).default(''),
  mistakesSummary: z.string().max(3000).default(''),
  riskRewardNotes: z.string().max(2000).default(''),
  whatWentRight: z.string().max(3000).default(''),
  whatWentWrong: z.string().max(3000).default(''),
  whatDidILearn: z.string().max(3000).default(''),
});

export const watchlistInputSchema = z.object({
  instrument: z.string().trim().min(1, 'Instrument name is required').max(120),
  symbol: z.string().trim().max(60).optional().default(''),
  exchange: z.enum([
    'NSE',
    'BSE',
    'MCX',
    'NFO',
    'BFO',
    'CDS',
    'NASDAQ',
    'NYSE',
    'CRYPTO',
    'FOREX',
    'OTHER',
  ]).default('NSE'),
  segment: z.enum([
    'Intraday',
    'Swing Trading',
    'Scalping',
    'Options',
    'Futures',
    'Equity',
    'Other',
  ]).default('Intraday'),
  side: z.enum(['BUY', 'SELL']).default('BUY'),
  plannedEntry: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  target: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  stopLoss: z.union([z.coerce.number().positive(), z.null(), z.literal('')]).optional().transform((v) => (v === '' || v === undefined ? null : v)),
  tradingSetup: z.string().max(200).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  status: z.enum(['Watching', 'Setup Ready', 'Trade Taken', 'Cancelled']).default('Watching'),
});

export const mistakeLogInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tradeId: z.string().optional(),
  instrument: z.string().max(120).optional().default(''),
  mistakeType: z.string().trim().min(1, 'Select a mistake type').max(100),
  severity: z.enum(['low', 'medium', 'high']).default('medium'),
  financialImpact: z.coerce.number().min(0, 'Enter positive loss amount').default(0),
  description: z.string().max(1500).optional().default(''),
  correctiveAction: z.string().max(1000).optional().default(''),
});

export const psychologyLogInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preFeeling: z.string().max(100).default('Calm & Focused'),
  confidenceLevel: z.coerce.number().min(1).max(10).default(7),
  emotionallyReady: z.boolean().default(true),
  tradingObjective: z.string().max(1000).default(''),
  sleepQuality: z.coerce.number().min(1).max(5).optional(),
  stressLevel: z.coerce.number().min(1).max(10).optional(),
  followedStrategy: z.boolean().nullable().default(null),
  tradedEmotionally: z.boolean().nullable().default(null),
  followedRiskManagement: z.boolean().nullable().default(null),
  satisfiedWithDecisions: z.boolean().nullable().default(null),
  impulsiveTradeCount: z.coerce.number().int().min(0).default(0),
  revengeTradeCount: z.coerce.number().int().min(0).default(0),
  fearLevel: z.coerce.number().min(1).max(10).default(3),
  greedLevel: z.coerce.number().min(1).max(10).default(3),
  notes: z.string().max(2500).default(''),
});

export const brokerageConfigSchema = z.object({
  mode: z.enum(['flat_per_order', 'percentage', 'per_lot', 'manual']),
  flatPerOrder: z.coerce.number().min(0),
  percentageRate: z.coerce.number().min(0).max(10),
  perLotFee: z.coerce.number().min(0),
  sttRatePct: z.coerce.number().min(0).max(5),
  exchangeChargePct: z.coerce.number().min(0).max(5),
  sebiChargePct: z.coerce.number().min(0).max(1),
  gstPct: z.coerce.number().min(0).max(50),
  stampDutyPct: z.coerce.number().min(0).max(5),
  autoCalculate: z.boolean(),
});

export const settingsUpdateSchema = z.object({
  startingCapital: z.coerce.number().min(0).optional(),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']).optional(),
  timezone: z.string().min(1).max(80).optional(),
  dailyRiskLimit: z.coerce.number().min(0).optional(),
  dailyProfitTarget: z.coerce.number().min(0).optional(),
  maxTradesPerDay: z.coerce.number().int().min(1).max(500).optional(),
  defaultExchange: z
    .enum(['NSE', 'BSE', 'MCX', 'NFO', 'BFO', 'CDS', 'NASDAQ', 'NYSE', 'CRYPTO', 'FOREX', 'OTHER'])
    .optional(),
  defaultSegment: z
    .enum(['Intraday', 'Swing Trading', 'Scalping', 'Options', 'Futures', 'Equity', 'Other'])
    .optional(),
  defaultBrokerage: brokerageConfigSchema.optional(),
  strategies: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  notifications: z
    .object({
      dailySummary: z.boolean(),
      weeklySummary: z.boolean(),
      monthlySummary: z.boolean(),
      dailyLossLimitAlert: z.boolean(),
      missingJournalReminder: z.boolean(),
      repeatedMistakeAlert: z.boolean(),
      overtradingAlert: z.boolean(),
      emailChannelEnabled: z.boolean(),
      whatsappChannelEnabled: z.boolean(),
      telegramChannelEnabled: z.boolean(),
    })
    .optional(),
});

export const reportRequestSchema = z.object({
  type: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const insightQuerySchema = z.object({
  question: z.string().trim().min(2).max(500),
});

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
});
