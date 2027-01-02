export type UserRole = 'owner' | 'admin' | 'trader' | 'viewer';
export type UserStatus = 'active' | 'disabled' | 'invited';

export type TradeSide = 'BUY' | 'SELL';
export type TradeSegment =
  | 'Intraday'
  | 'Swing Trading'
  | 'Scalping'
  | 'Options'
  | 'Futures'
  | 'Equity'
  | 'Other';
export type TradeOutcome = 'Profit' | 'Loss' | 'Breakeven' | 'Open';
export type Exchange = 'NSE' | 'BSE' | 'MCX' | 'NFO' | 'BFO' | 'CDS' | 'NASDAQ' | 'NYSE' | 'CRYPTO' | 'FOREX' | 'OTHER';
export type WatchlistStatus = 'Watching' | 'Setup Ready' | 'Trade Taken' | 'Cancelled';
export type ReportType = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';
export type BrokerageMode = 'flat_per_order' | 'percentage' | 'per_lot' | 'manual';

export const MISTAKE_TYPES = [
  'Entered without confirmation',
  'Ignored stop loss',
  'Overtrading',
  'Revenge trading',
  'FOMO entry',
  'Exited too early',
  'Held losing position too long',
  'Took excessive risk',
  'Traded emotionally',
  'Did not follow strategy',
  'Increased quantity unnecessarily',
  'No stop loss placed',
  'Other',
] as const;

export type MistakeType = (typeof MISTAKE_TYPES)[number];

export const EMOTIONAL_STATES = [
  'Calm & Focused',
  'Confident',
  'Cautious',
  'Anxious',
  'Excited / Euphoric',
  'Frustrated',
  'Impatient',
  'Fearful',
  'Greedy',
  'Tilted / Revenge',
  'Bored',
  'Neutral',
] as const;

export type EmotionalState = (typeof EMOTIONAL_STATES)[number];

export const MARKET_CONDITIONS = [
  'Trending Bullish',
  'Trending Bearish',
  'Sideways / Rangebound',
  'High Volatility',
  'Low Volatility',
  'Breakout / Momentum',
  'Reversal / Choppy',
  'News / Event Driven',
] as const;

export type MarketCondition = (typeof MARKET_CONDITIONS)[number];

export interface BrokerageConfig {
  mode: BrokerageMode;
  flatPerOrder: number;       // e.g. ₹20 per executed order (buy + sell = 2 orders)
  percentageRate: number;     // e.g. 0.03 (%) of turnover
  perLotFee: number;          // e.g. ₹20 per lot for F&O
  sttRatePct: number;         // Securities Transaction Tax (%)
  exchangeChargePct: number;  // Exchange turnover charge (%)
  sebiChargePct: number;      // SEBI turnover fee (%)
  gstPct: number;             // GST on brokerage + exchange charges (%)
  stampDutyPct: number;       // Stamp duty on buy turnover (%)
  autoCalculate: boolean;
}

export interface PartialExit {
  id: string;
  price: number;
  quantity: number;      // number of units (or lots when lotSize applies)
  time?: string;
  charges?: number;
  notes?: string;
}

export interface TradeAttachment {
  id: string;
  name: string;
  category: 'before' | 'after' | 'chart' | 'document';
  url: string;
  storagePath: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

export interface UserProfile {
  uid: string;
  phone: string;          // normalized digits e.g. 7257857609
  displayName: string;
  email?: string;
  role: UserRole;
  status: UserStatus;
  workspaceId?: string;   // tenant/workspace root UID (defaults to own uid for self-signup/owner)
  createdByUid?: string;  // UID of parent user who added this sub-user (undefined/self for self-signup)
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface UserSettings {
  userId: string;
  startingCapital: number;
  currency: CurrencyCode;
  timezone: string;
  dailyRiskLimit: number;
  dailyProfitTarget: number;
  maxTradesPerDay: number;
  defaultExchange: Exchange;
  defaultSegment: TradeSegment;
  defaultBrokerage: BrokerageConfig;
  segmentBrokerageOverrides?: Partial<Record<TradeSegment, Partial<BrokerageConfig>>>;
  strategies: string[];
  notifications: {
    dailySummary: boolean;
    weeklySummary: boolean;
    monthlySummary: boolean;
    dailyLossLimitAlert: boolean;
    missingJournalReminder: boolean;
    repeatedMistakeAlert: boolean;
    overtradingAlert: boolean;
    emailChannelEnabled: boolean;
    whatsappChannelEnabled: boolean;
    telegramChannelEnabled: boolean;
  };
  updatedAt: string;
}

export interface Trade {
  id: string;
  userId: string;
  // Basic info
  tradeDate: string;          // YYYY-MM-DD in user timezone
  entryTime?: string;         // HH:mm
  exitTime?: string;          // HH:mm
  instrument: string;         // Stock / Instrument Name e.g. "NIFTY 24500 CE"
  symbol: string;             // e.g. "NIFTY24500CE"
  exchange: Exchange;
  segment: TradeSegment;
  strategy: string;
  // Execution details
  side: TradeSide;
  entryPrice: number;
  exitPrice: number | null;   // null if open trade
  quantity: number;           // total units OR number of lots (multiplied by lotSize for F&O)
  lotSize: number;            // 1 for equity/spot, contract multiplier for Options/Futures
  lots?: number;              // explicit lots count if user entered in lots
  partialExits?: PartialExit[];
  targetPrice?: number | null;
  stopLoss?: number | null;
  // Financials (calculated deterministically)
  capitalUsed: number;
  grossPnL: number;
  brokerage: number;
  otherCharges: number;
  netPnL: number;
  returnPct: number;
  riskRewardRatio: number | null;
  plannedRiskAmount: number | null;
  outcome: TradeOutcome;
  // Journal context
  entryReason?: string;
  exitReason?: string;
  marketConditions?: string;
  tradeSetup?: string;
  mistakes: string[];
  lessonsLearned?: string;
  emotionalState?: string;
  confidenceLevel?: number;   // 1-10
  notes?: string;
  tags?: string[];
  attachments: TradeAttachment[];
  watchlistItemId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyJournalWatchItem {
  id: string;
  instrument: string;
  plannedEntry: number | null;
  target: number | null;
  stopLoss: number | null;
  reason: string;
}

export interface DailyJournal {
  id: string;                 // `${userId}_${date}`
  userId: string;
  date: string;               // YYYY-MM-DD
  dayOfWeek: string;
  startingBalance: number;
  marketOpeningNotes: string;
  tradingGoal: string;
  dailyRiskLimit: number;
  watchlistItems: DailyJournalWatchItem[];
  // Observations after market close
  marketMovement: string;
  mistakesSummary: string;
  riskRewardNotes: string;
  whatWentRight: string;
  whatWentWrong: string;
  whatDidILearn: string;
  // Cached summary snapshot (always recomputed dynamically on read/save too)
  closingBalance?: number;
  totalProfit?: number;
  totalLoss?: number;
  netPnL?: number;
  totalBrokerage?: number;
  tradeCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WatchlistItem {
  id: string;
  userId: string;
  instrument: string;
  symbol: string;
  exchange: Exchange;
  segment: TradeSegment;
  side: TradeSide;
  plannedEntry: number | null;
  target: number | null;
  stopLoss: number | null;
  riskReward: number | null;
  tradingSetup: string;
  notes: string;
  status: WatchlistStatus;
  linkedTradeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MistakeLog {
  id: string;
  userId: string;
  date: string;               // YYYY-MM-DD
  tradeId?: string;
  instrument?: string;
  mistakeType: string;
  severity: 'low' | 'medium' | 'high';
  financialImpact: number;    // negative or positive loss impact in currency (stored as absolute loss or signed PnL)
  description: string;
  correctiveAction: string;
  createdAt: string;
  updatedAt: string;
}

export interface PsychologyLog {
  id: string;
  userId: string;
  date: string;               // YYYY-MM-DD
  // Pre-market check-in
  preFeeling: string;
  confidenceLevel: number;    // 1-10
  emotionallyReady: boolean;
  tradingObjective: string;
  sleepQuality?: number;      // 1-5
  stressLevel?: number;       // 1-10
  // Post-market review
  followedStrategy: boolean | null;
  tradedEmotionally: boolean | null;
  followedRiskManagement: boolean | null;
  satisfiedWithDecisions: boolean | null;
  impulsiveTradeCount: number;
  revengeTradeCount: number;
  fearLevel: number;          // 1-10
  greedLevel: number;         // 1-10
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedReport {
  id: string;
  userId: string;
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  title: string;
  summary: {
    totalTrades: number;
    openTrades: number;
    winningTrades: number;
    losingTrades: number;
    breakevenTrades: number;
    totalProfit: number;
    totalLoss: number;
    grossPnL: number;
    netPnL: number;
    totalBrokerage: number;
    totalCharges: number;
    winRate: number;
    avgWin: number;
    avgLoss: number;
    profitFactor: number | null;
    expectancy: number;
    closingBalance: number;
    startingBalance: number;
    maxDrawdown: number;
    avgRiskReward: number | null;
  };
  analysis: {
    bestTrade: { id: string; instrument: string; netPnL: number; tradeDate: string } | null;
    worstTrade: { id: string; instrument: string; netPnL: number; tradeDate: string } | null;
    mostProfitableInstrument: { name: string; netPnL: number; trades: number } | null;
    worstInstrument: { name: string; netPnL: number; trades: number } | null;
    bestStrategy: { name: string; netPnL: number; trades: number; winRate: number } | null;
    biggestMistake: { type: string; count: number; financialImpact: number } | null;
    mostCommonMistake: { type: string; count: number; financialImpact: number } | null;
    riskManagementScore: number;
    tradesWithoutStopLoss: number;
    overtradingDays: string[];
  };
  feedback: string[];
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'daily_summary'
    | 'weekly_summary'
    | 'monthly_summary'
    | 'daily_loss_limit'
    | 'missing_journal'
    | 'repeated_mistake'
    | 'overtrading'
    | 'system';
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  read: boolean;
  link?: string;
  createdAt: string;
}

export interface PnLCalculationInput {
  side: TradeSide;
  entryPrice: number;
  exitPrice: number | null;
  quantity: number;
  lotSize?: number;
  stopLoss?: number | null;
  targetPrice?: number | null;
  segment: TradeSegment;
  brokerage?: number;
  otherCharges?: number;
  partialExits?: PartialExit[];
  brokerageConfig?: BrokerageConfig;
  autoCalculateCharges?: boolean;
}

export interface PnLCalculationResult {
  effectiveQuantity: number;
  capitalUsed: number;
  weightedExitPrice: number | null;
  grossPnL: number;
  brokerage: number;
  otherCharges: number;
  totalCharges: number;
  netPnL: number;
  returnPct: number;
  riskRewardRatio: number | null;
  plannedRiskAmount: number | null;
  outcome: TradeOutcome;
  chargeBreakdown: {
    brokerage: number;
    stt: number;
    exchangeCharges: number;
    sebiCharges: number;
    gst: number;
    stampDuty: number;
  };
}

export interface DashboardMetrics {
  startingCapital: number;
  currentBalance: number;
  grossProfit: number;
  grossLoss: number;
  totalProfit: number;
  totalLoss: number;
  grossPnL: number;
  netPnL: number;
  totalBrokerage: number;
  totalOtherCharges: number;
  totalCharges: number;
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRate: number;
  lossRate: number;
  avgProfitPerTrade: number;
  avgLossPerTrade: number;
  avgNetPnLPerTrade: number;
  profitFactor: number | null;
  expectancy: number;
  avgRiskReward: number | null;
  maxDrawdown: number;
  maxDrawdownPct: number;
  recoveryFactor: number | null;
  currentWinningStreak: number;
  currentLosingStreak: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  bestTradingDay: { date: string; netPnL: number; trades: number } | null;
  worstTradingDay: { date: string; netPnL: number; trades: number } | null;
  biggestWinningTrade: { id: string; instrument: string; tradeDate: string; netPnL: number } | null;
  biggestLosingTrade: { id: string; instrument: string; tradeDate: string; netPnL: number } | null;
}

export interface BehavioralPattern {
  id: string;
  category: 'overtrading' | 'repeated_losses' | 'risk_reward' | 'no_stop_loss' | 'position_sizing' | 'early_exit' | 'holding_losers' | 'strength';
  severity: 'info' | 'warning' | 'danger' | 'positive';
  title: string;
  evidence: string;
  recommendation: string;
  metricValue?: string;
}

export interface PlatformConfig {
  allowPublicSignup: boolean;
  allowGoogleLogin: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementEnabled: boolean;
  announcementMessage: string;
  announcementType: 'info' | 'warning' | 'success';
  aiInsightsEnabled: boolean;
  liveMarketQuotesEnabled: boolean;
  maxUsersPerWorkspace: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorUid: string;
  actorName: string;
  targetUid?: string;
  targetLabel?: string;
  details?: string;
  createdAt: string;
}

export type BrokerId = 'dhan' | 'upstox' | 'zerodha' | 'fyers' | 'angelone';

export interface BrokerConnectionPublic {
  id: string;
  broker: BrokerId;
  label: string;
  clientIdMasked: string;
  status: 'connected' | 'expired' | 'error';
  lastSyncedAt?: string;
  lastSyncCount?: number;
  lastSyncError?: string;
  updatedAt: string;
}

export interface BrokerSyncResult {
  broker: BrokerId;
  fillsFetched: number;
  tradesImported: number;
  tradesSkippedDuplicate: number;
  openTradesCreated: number;
  closedTradesCreated: number;
  syncedAt: string;
}
