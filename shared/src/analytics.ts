import {
  BehavioralPattern,
  DashboardMetrics,
  MistakeLog,
  PsychologyLog,
  Trade,
} from './types.js';

const round2 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

const getDayName = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    dt.getUTCDay()
  ];
};

const sortTradesChronologically = (trades: Trade[]): Trade[] =>
  [...trades].sort((a, b) => {
    if (a.tradeDate !== b.tradeDate) return a.tradeDate.localeCompare(b.tradeDate);
    const ta = a.entryTime || '00:00';
    const tb = b.entryTime || '00:00';
    if (ta !== tb) return ta.localeCompare(tb);
    return a.createdAt.localeCompare(b.createdAt);
  });

export const calculateDashboardMetrics = (
  trades: Trade[],
  startingCapital: number,
): DashboardMetrics => {
  const ordered = sortTradesChronologically(trades);
  const closed = ordered.filter((t) => t.outcome !== 'Open');
  const openTrades = ordered.length - closed.length;

  const winners = closed.filter((t) => t.netPnL > 0.01);
  const losers = closed.filter((t) => t.netPnL < -0.01);
  const breakeven = closed.length - winners.length - losers.length;

  const grossProfit = round2(
    closed.reduce((sum, t) => sum + (t.grossPnL > 0 ? t.grossPnL : 0), 0),
  );
  const grossLoss = round2(
    closed.reduce((sum, t) => sum + (t.grossPnL < 0 ? Math.abs(t.grossPnL) : 0), 0),
  );
  const grossPnL = round2(closed.reduce((sum, t) => sum + t.grossPnL, 0));

  const totalProfit = round2(winners.reduce((sum, t) => sum + t.netPnL, 0));
  const totalLoss = round2(losers.reduce((sum, t) => sum + Math.abs(t.netPnL), 0));
  const netPnL = round2(closed.reduce((sum, t) => sum + t.netPnL, 0));

  const totalBrokerage = round2(ordered.reduce((sum, t) => sum + (t.brokerage || 0), 0));
  const totalOtherCharges = round2(ordered.reduce((sum, t) => sum + (t.otherCharges || 0), 0));
  const totalCharges = round2(totalBrokerage + totalOtherCharges);

  const winRate = closed.length > 0 ? round2((winners.length / closed.length) * 100) : 0;
  const lossRate = closed.length > 0 ? round2((losers.length / closed.length) * 100) : 0;

  const avgProfitPerTrade = winners.length > 0 ? round2(totalProfit / winners.length) : 0;
  const avgLossPerTrade = losers.length > 0 ? round2(totalLoss / losers.length) : 0;
  const avgNetPnLPerTrade = closed.length > 0 ? round2(netPnL / closed.length) : 0;

  const profitFactor =
    totalLoss > 0 ? round2(totalProfit / totalLoss) : totalProfit > 0 ? null : 0;

  const expectancy =
    closed.length > 0
      ? round2((winRate / 100) * avgProfitPerTrade - (lossRate / 100) * avgLossPerTrade)
      : 0;

  const rrTrades = closed.filter(
    (t) => typeof t.riskRewardRatio === 'number' && Number.isFinite(t.riskRewardRatio),
  );
  const avgRiskReward =
    rrTrades.length > 0
      ? round2(
          rrTrades.reduce((sum, t) => sum + (t.riskRewardRatio ?? 0), 0) / rrTrades.length,
        )
      : avgLossPerTrade > 0
        ? round2(avgProfitPerTrade / avgLossPerTrade)
        : null;

  // Drawdown & streaks
  let equity = startingCapital;
  let peak = startingCapital;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;

  let curWin = 0;
  let curLoss = 0;
  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;

  for (const t of closed) {
    equity = round2(equity + t.netPnL);
    if (equity > peak) peak = equity;
    const dd = round2(peak - equity);
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      maxDrawdownPct = peak > 0 ? round2((dd / peak) * 100) : 0;
    }

    if (t.netPnL > 0.01) {
      curWin += 1;
      curLoss = 0;
      if (curWin > maxConsecutiveWins) maxConsecutiveWins = curWin;
    } else if (t.netPnL < -0.01) {
      curLoss += 1;
      curWin = 0;
      if (curLoss > maxConsecutiveLosses) maxConsecutiveLosses = curLoss;
    } else {
      curWin = 0;
      curLoss = 0;
    }
  }

  const recoveryFactor =
    maxDrawdown > 0 ? round2(netPnL / maxDrawdown) : netPnL > 0 ? null : 0;

  // Daily aggregations for best/worst day
  const dayMap = new Map<string, { netPnL: number; trades: number }>();
  for (const t of closed) {
    const existing = dayMap.get(t.tradeDate) ?? { netPnL: 0, trades: 0 };
    existing.netPnL = round2(existing.netPnL + t.netPnL);
    existing.trades += 1;
    dayMap.set(t.tradeDate, existing);
  }

  let bestTradingDay: DashboardMetrics['bestTradingDay'] = null;
  let worstTradingDay: DashboardMetrics['worstTradingDay'] = null;
  for (const [date, val] of dayMap.entries()) {
    if (!bestTradingDay || val.netPnL > bestTradingDay.netPnL) {
      bestTradingDay = { date, netPnL: val.netPnL, trades: val.trades };
    }
    if (!worstTradingDay || val.netPnL < worstTradingDay.netPnL) {
      worstTradingDay = { date, netPnL: val.netPnL, trades: val.trades };
    }
  }

  let biggestWinningTrade: DashboardMetrics['biggestWinningTrade'] = null;
  let biggestLosingTrade: DashboardMetrics['biggestLosingTrade'] = null;
  for (const t of winners) {
    if (!biggestWinningTrade || t.netPnL > biggestWinningTrade.netPnL) {
      biggestWinningTrade = {
        id: t.id,
        instrument: t.instrument,
        tradeDate: t.tradeDate,
        netPnL: t.netPnL,
      };
    }
  }
  for (const t of losers) {
    if (!biggestLosingTrade || t.netPnL < biggestLosingTrade.netPnL) {
      biggestLosingTrade = {
        id: t.id,
        instrument: t.instrument,
        tradeDate: t.tradeDate,
        netPnL: t.netPnL,
      };
    }
  }

  return {
    startingCapital: round2(startingCapital),
    currentBalance: round2(startingCapital + netPnL),
    grossProfit,
    grossLoss,
    totalProfit,
    totalLoss,
    grossPnL,
    netPnL,
    totalBrokerage,
    totalOtherCharges,
    totalCharges,
    totalTrades: ordered.length,
    closedTrades: closed.length,
    openTrades,
    winningTrades: winners.length,
    losingTrades: losers.length,
    breakevenTrades: breakeven,
    winRate,
    lossRate,
    avgProfitPerTrade,
    avgLossPerTrade,
    avgNetPnLPerTrade,
    profitFactor,
    expectancy,
    avgRiskReward,
    maxDrawdown,
    maxDrawdownPct,
    recoveryFactor,
    currentWinningStreak: curWin,
    currentLosingStreak: curLoss,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    bestTradingDay,
    worstTradingDay,
    biggestWinningTrade,
    biggestLosingTrade,
  };
};

export interface GroupPerformance {
  name: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  grossPnL: number;
  netPnL: number;
  brokerage: number;
  avgPnL: number;
}

const aggregateBy = (
  trades: Trade[],
  keyFn: (t: Trade) => string,
): GroupPerformance[] => {
  const closed = trades.filter((t) => t.outcome !== 'Open');
  const map = new Map<string, GroupPerformance>();
  for (const t of closed) {
    const key = keyFn(t) || 'Unspecified';
    const item = map.get(key) ?? {
      name: key,
      trades: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      grossPnL: 0,
      netPnL: 0,
      brokerage: 0,
      avgPnL: 0,
    };
    item.trades += 1;
    if (t.netPnL > 0.01) item.wins += 1;
    else if (t.netPnL < -0.01) item.losses += 1;
    item.grossPnL = round2(item.grossPnL + t.grossPnL);
    item.netPnL = round2(item.netPnL + t.netPnL);
    item.brokerage = round2(item.brokerage + t.brokerage + t.otherCharges);
    map.set(key, item);
  }
  return Array.from(map.values())
    .map((item) => ({
      ...item,
      winRate: item.trades > 0 ? round2((item.wins / item.trades) * 100) : 0,
      avgPnL: item.trades > 0 ? round2(item.netPnL / item.trades) : 0,
    }))
    .sort((a, b) => b.netPnL - a.netPnL);
};

export const buildEquityCurve = (trades: Trade[], startingCapital: number) => {
  const ordered = sortTradesChronologically(trades).filter((t) => t.outcome !== 'Open');
  const dayMap = new Map<string, { netPnL: number; grossPnL: number; brokerage: number; trades: number }>();
  for (const t of ordered) {
    const prev = dayMap.get(t.tradeDate) ?? { netPnL: 0, grossPnL: 0, brokerage: 0, trades: 0 };
    prev.netPnL = round2(prev.netPnL + t.netPnL);
    prev.grossPnL = round2(prev.grossPnL + t.grossPnL);
    prev.brokerage = round2(prev.brokerage + t.brokerage + t.otherCharges);
    prev.trades += 1;
    dayMap.set(t.tradeDate, prev);
  }

  let balance = startingCapital;
  let peak = startingCapital;
  return Array.from(dayMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, data]) => {
      balance = round2(balance + data.netPnL);
      if (balance > peak) peak = balance;
      const drawdown = round2(peak - balance);
      return {
        date,
        day: getDayName(date).slice(0, 3),
        dailyPnL: data.netPnL,
        grossPnL: data.grossPnL,
        charges: data.brokerage,
        trades: data.trades,
        equity: balance,
        drawdown: -drawdown,
      };
    });
};

export const buildMonthlyPnL = (trades: Trade[]) => {
  const closed = trades.filter((t) => t.outcome !== 'Open');
  const map = new Map<string, { month: string; netPnL: number; grossPnL: number; trades: number; wins: number; charges: number }>();
  for (const t of closed) {
    const month = t.tradeDate.slice(0, 7);
    const prev = map.get(month) ?? { month, netPnL: 0, grossPnL: 0, trades: 0, wins: 0, charges: 0 };
    prev.netPnL = round2(prev.netPnL + t.netPnL);
    prev.grossPnL = round2(prev.grossPnL + t.grossPnL);
    prev.trades += 1;
    if (t.netPnL > 0.01) prev.wins += 1;
    prev.charges = round2(prev.charges + t.brokerage + t.otherCharges);
    map.set(month, prev);
  }
  return Array.from(map.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      winRate: m.trades > 0 ? round2((m.wins / m.trades) * 100) : 0,
    }));
};

export const buildProfitDistribution = (trades: Trade[]) => {
  const closed = trades.filter((t) => t.outcome !== 'Open');
  if (closed.length === 0) return [];
  const pnls = closed.map((t) => t.netPnL);
  const min = Math.min(...pnls);
  const max = Math.max(...pnls);
  if (min === max) {
    return [{ range: `${round2(min)}`, count: closed.length, isProfit: min >= 0 }];
  }
  const bucketCount = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(closed.length))));
  const step = (max - min) / bucketCount;
  const buckets = Array.from({ length: bucketCount }, (_, i) => {
    const start = round2(min + i * step);
    const end = round2(min + (i + 1) * step);
    return {
      range: `${Math.round(start)} to ${Math.round(end)}`,
      min: start,
      max: end,
      count: 0,
      isProfit: (start + end) / 2 >= 0,
    };
  });
  for (const val of pnls) {
    const idx = Math.min(bucketCount - 1, Math.floor((val - min) / step));
    buckets[idx].count += 1;
  }
  return buckets;
};

export const buildBehavioralBreakdown = (trades: Trade[]) => ({
  byInstrument: aggregateBy(trades, (t) => t.instrument),
  byStrategy: aggregateBy(trades, (t) => t.strategy),
  bySegment: aggregateBy(trades, (t) => t.segment),
  byDayOfWeek: aggregateBy(trades, (t) => getDayName(t.tradeDate)),
  byMarketCondition: aggregateBy(trades, (t) => t.marketConditions || 'Unspecified'),
  byEmotion: aggregateBy(trades, (t) => t.emotionalState || 'Unspecified'),
  byEntryHour: aggregateBy(trades, (t) => {
    if (!t.entryTime || !t.entryTime.includes(':')) return 'Unspecified';
    const hour = t.entryTime.split(':')[0].padStart(2, '0');
    return `${hour}:00`;
  }),
  byExitHour: aggregateBy(trades, (t) => {
    if (!t.exitTime || !t.exitTime.includes(':')) return 'Unspecified';
    const hour = t.exitTime.split(':')[0].padStart(2, '0');
    return `${hour}:00`;
  }),
});

export const detectBehavioralPatterns = (
  trades: Trade[],
  maxTradesPerDay = 6,
): BehavioralPattern[] => {
  const patterns: BehavioralPattern[] = [];
  const closed = sortTradesChronologically(trades).filter((t) => t.outcome !== 'Open');
  if (closed.length < 3) return patterns;

  // 1. Overtrading detection
  const tradesByDay = new Map<string, Trade[]>();
  for (const t of closed) {
    const list = tradesByDay.get(t.tradeDate) ?? [];
    list.push(t);
    tradesByDay.set(t.tradeDate, list);
  }
  const overtradingDays = Array.from(tradesByDay.entries()).filter(
    ([, list]) => list.length > maxTradesPerDay,
  );
  if (overtradingDays.length > 0) {
    const otPnL = round2(
      overtradingDays.reduce(
        (sum, [, list]) => sum + list.reduce((s, t) => s + t.netPnL, 0),
        0,
      ),
    );
    patterns.push({
      id: 'overtrading',
      category: 'overtrading',
      severity: otPnL < 0 ? 'danger' : 'warning',
      title: 'Overtrading Detected',
      evidence: `You exceeded ${maxTradesPerDay} trades/day on ${overtradingDays.length} session(s) with combined P/L of ${otPnL.toLocaleString()}.`,
      recommendation:
        'Cap daily trade count and stop trading once your max trades or daily loss limit is reached.',
      metricValue: `${overtradingDays.length} day(s)`,
    });
  }

  // 2. Trading without stop loss
  const noSL = closed.filter((t) => !t.stopLoss || t.stopLoss <= 0);
  if (noSL.length > 0) {
    const noSLPct = round2((noSL.length / closed.length) * 100);
    const noSLPnL = round2(noSL.reduce((s, t) => s + t.netPnL, 0));
    patterns.push({
      id: 'no-stop-loss',
      category: 'no_stop_loss',
      severity: noSLPct >= 30 ? 'danger' : 'warning',
      title: 'Trades Executed Without Stop Loss',
      evidence: `${noSL.length} of ${closed.length} closed trades (${noSLPct}%) had no recorded stop loss. Net P/L on those trades: ${noSLPnL.toLocaleString()}.`,
      recommendation: 'Define a hard stop loss before entering every position.',
      metricValue: `${noSLPct}%`,
    });
  }

  // 3. Repeated losses on an instrument
  const instStats = aggregateBy(closed, (t) => t.instrument);
  const problemInst = instStats.find((i) => i.losses >= 3 && i.netPnL < 0 && i.winRate < 40);
  if (problemInst) {
    patterns.push({
      id: `repeat-loss-${problemInst.name}`,
      category: 'repeated_losses',
      severity: 'danger',
      title: `Repeated Losses in ${problemInst.name}`,
      evidence: `${problemInst.losses} losing trades out of ${problemInst.trades} (${problemInst.winRate}% win rate), net P/L ${problemInst.netPnL.toLocaleString()}.`,
      recommendation: `Pause trading ${problemInst.name} until you review your setups on it.`,
      metricValue: `${problemInst.netPnL.toLocaleString()}`,
    });
  }

  // 4. Poor risk/reward (average win < average loss)
  const metrics = calculateDashboardMetrics(closed, 0);
  if (
    metrics.winningTrades >= 2 &&
    metrics.losingTrades >= 2 &&
    metrics.avgLossPerTrade > metrics.avgProfitPerTrade * 1.2
  ) {
    const ratio = round2(metrics.avgProfitPerTrade / metrics.avgLossPerTrade);
    patterns.push({
      id: 'poor-rr',
      category: 'risk_reward',
      severity: 'warning',
      title: 'Average Loss Exceeds Average Win',
      evidence: `Average win (${metrics.avgProfitPerTrade.toLocaleString()}) vs average loss (${metrics.avgLossPerTrade.toLocaleString()}) gives a realized ratio of ${ratio}:1.`,
      recommendation: 'Avoid cutting winners early and enforce strict stop-loss discipline so winners outsize losers.',
      metricValue: `${ratio}:1`,
    });
  }

  // 5. Increasing position size after losses
  let sizeUpAfterLoss = 0;
  let lossTransitions = 0;
  for (let i = 1; i < closed.length; i++) {
    const prev = closed[i - 1];
    const curr = closed[i];
    if (prev.netPnL < 0) {
      lossTransitions += 1;
      if (curr.capitalUsed > prev.capitalUsed * 1.25) {
        sizeUpAfterLoss += 1;
      }
    }
  }
  if (lossTransitions >= 2 && sizeUpAfterLoss >= 2 && sizeUpAfterLoss / lossTransitions >= 0.4) {
    patterns.push({
      id: 'size-after-loss',
      category: 'position_sizing',
      severity: 'danger',
      title: 'Position Size Increased After Losses',
      evidence: `On ${sizeUpAfterLoss} of ${lossTransitions} trades following a loss, capital used jumped >25%. This often signals revenge trading.`,
      recommendation: 'Keep risk per trade fixed or reduce size by 50% after a losing trade.',
      metricValue: `${sizeUpAfterLoss}/${lossTransitions}`,
    });
  }

  // 6. Early exits / holding losers recorded in mistakes
  const earlyExitCount = closed.filter((t) =>
    t.mistakes.some((m) => m.toLowerCase().includes('early')),
  ).length;
  if (earlyExitCount >= 2) {
    patterns.push({
      id: 'early-exit',
      category: 'early_exit',
      severity: 'warning',
      title: 'Exiting Profitable Trades Too Early',
      evidence: `Tagged "Exited too early" on ${earlyExitCount} trade(s).`,
      recommendation: 'Trail your stop loss or take partial profits instead of closing the full position prematurely.',
      metricValue: `${earlyExitCount} trade(s)`,
    });
  }

  const holdingLosersCount = closed.filter((t) =>
    t.mistakes.some((m) => m.toLowerCase().includes('held losing')),
  ).length;
  if (holdingLosersCount >= 2) {
    patterns.push({
      id: 'holding-losers',
      category: 'holding_losers',
      severity: 'danger',
      title: 'Holding Losing Trades Too Long',
      evidence: `Tagged "Held losing position too long" on ${holdingLosersCount} trade(s).`,
      recommendation: 'Accept small planned losses immediately at your stop-loss level.',
      metricValue: `${holdingLosersCount} trade(s)`,
    });
  }

  // 7. Highlight a real strength if present
  const bestStrategy = aggregateBy(closed, (t) => t.strategy).find(
    (s) => s.trades >= 3 && s.netPnL > 0 && s.winRate >= 55,
  );
  if (bestStrategy) {
    patterns.push({
      id: `strength-${bestStrategy.name}`,
      category: 'strength',
      severity: 'positive',
      title: `Strong Edge in ${bestStrategy.name}`,
      evidence: `${bestStrategy.trades} trades with ${bestStrategy.winRate}% win rate and ${bestStrategy.netPnL.toLocaleString()} net P/L.`,
      recommendation: 'Consider prioritizing A+ setups matching this strategy and keeping position sizing consistent.',
      metricValue: `${bestStrategy.winRate}% WR`,
    });
  }

  return patterns;
};

export interface MistakeAnalyticsSummary {
  totalMistakes: number;
  totalFinancialImpact: number;
  mostRepeated: { type: string; count: number; financialImpact: number } | null;
  highestImpact: { type: string; count: number; financialImpact: number } | null;
  breakdown: Array<{ type: string; count: number; financialImpact: number }>;
  monthlyComparison: Array<{ month: string; count: number; financialImpact: number }>;
  improvementScore: number; // 0-100 deterministic score
  monthOverMonthDelta: number | null; // negative means fewer mistakes (improvement!)
}

export const analyzeMistakes = (
  mistakeLogs: MistakeLog[],
  trades: Trade[],
): MistakeAnalyticsSummary => {
  const byType = new Map<string, { type: string; count: number; financialImpact: number }>();
  const byMonth = new Map<string, { month: string; count: number; financialImpact: number }>();

  // Combine standalone mistake logs with trade-tagged mistakes (avoid double-counting when tradeId linked)
  const loggedTradeKeys = new Set<string>();
  for (const log of mistakeLogs) {
    if (log.tradeId) loggedTradeKeys.add(`${log.tradeId}::${log.mistakeType}`);
    const prev = byType.get(log.mistakeType) ?? { type: log.mistakeType, count: 0, financialImpact: 0 };
    prev.count += 1;
    prev.financialImpact = round2(prev.financialImpact + Math.abs(log.financialImpact || 0));
    byType.set(log.mistakeType, prev);

    const month = log.date.slice(0, 7);
    const mPrev = byMonth.get(month) ?? { month, count: 0, financialImpact: 0 };
    mPrev.count += 1;
    mPrev.financialImpact = round2(mPrev.financialImpact + Math.abs(log.financialImpact || 0));
    byMonth.set(month, mPrev);
  }

  for (const t of trades) {
    for (const m of t.mistakes || []) {
      if (loggedTradeKeys.has(`${t.id}::${m}`)) continue;
      const lossShare =
        t.netPnL < 0 ? round2(Math.abs(t.netPnL) / Math.max(1, t.mistakes.length)) : 0;
      const prev = byType.get(m) ?? { type: m, count: 0, financialImpact: 0 };
      prev.count += 1;
      prev.financialImpact = round2(prev.financialImpact + lossShare);
      byType.set(m, prev);

      const month = t.tradeDate.slice(0, 7);
      const mPrev = byMonth.get(month) ?? { month, count: 0, financialImpact: 0 };
      mPrev.count += 1;
      mPrev.financialImpact = round2(mPrev.financialImpact + lossShare);
      byMonth.set(month, mPrev);
    }
  }

  const breakdown = Array.from(byType.values()).sort((a, b) => b.count - a.count);
  const byImpact = [...breakdown].sort((a, b) => b.financialImpact - a.financialImpact);
  const monthlyComparison = Array.from(byMonth.values()).sort((a, b) =>
    a.month.localeCompare(b.month),
  );

  const totalMistakes = breakdown.reduce((s, b) => s + b.count, 0);
  const totalFinancialImpact = round2(
    breakdown.reduce((s, b) => s + b.financialImpact, 0),
  );

  // Improvement score: starts at 100, deducts based on mistake-rate per trade & stop loss discipline
  const closedTrades = trades.filter((t) => t.outcome !== 'Open');
  const mistakeRate = closedTrades.length > 0 ? totalMistakes / closedTrades.length : 0;
  const noSLRate =
    closedTrades.length > 0
      ? closedTrades.filter((t) => !t.stopLoss || t.stopLoss <= 0).length / closedTrades.length
      : 0;
  const rawScore = 100 - Math.min(60, mistakeRate * 35) - Math.min(25, noSLRate * 30);
  const improvementScore = closedTrades.length === 0 && totalMistakes === 0
    ? 100
    : Math.max(10, Math.min(100, Math.round(rawScore)));

  let monthOverMonthDelta: number | null = null;
  if (monthlyComparison.length >= 2) {
    const curr = monthlyComparison[monthlyComparison.length - 1];
    const prev = monthlyComparison[monthlyComparison.length - 2];
    monthOverMonthDelta = curr.count - prev.count;
  }

  return {
    totalMistakes,
    totalFinancialImpact,
    mostRepeated: breakdown[0] ?? null,
    highestImpact: byImpact[0] ?? null,
    breakdown,
    monthlyComparison,
    improvementScore,
    monthOverMonthDelta,
  };
};

export interface PsychologyReport {
  totalLogs: number;
  avgConfidence: number;
  avgFear: number;
  avgGreed: number;
  readyRate: number;
  strategyFollowRate: number;
  riskFollowRate: number;
  emotionalTradeRate: number;
  totalImpulsiveTrades: number;
  totalRevengeTrades: number;
  performanceByEmotion: GroupPerformance[];
  performanceByReadiness: Array<{ status: string; days: number; netPnL: number; avgPnL: number }>;
  trend: Array<{
    date: string;
    confidence: number;
    fear: number;
    greed: number;
    dailyPnL: number;
  }>;
}

export const buildPsychologyReport = (
  logs: PsychologyLog[],
  trades: Trade[],
): PsychologyReport => {
  const closed = trades.filter((t) => t.outcome !== 'Open');
  const dayPnL = new Map<string, number>();
  for (const t of closed) {
    dayPnL.set(t.tradeDate, round2((dayPnL.get(t.tradeDate) ?? 0) + t.netPnL));
  }

  const ordered = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const avg = (arr: number[]) =>
    arr.length > 0 ? round2(arr.reduce((s, n) => s + n, 0) / arr.length) : 0;

  const pctTrue = (arr: Array<boolean | null>) => {
    const valid = arr.filter((v): v is boolean => v !== null);
    if (valid.length === 0) return 0;
    return round2((valid.filter(Boolean).length / valid.length) * 100);
  };

  let readyDays = 0;
  let readyPnL = 0;
  let notReadyDays = 0;
  let notReadyPnL = 0;

  for (const l of ordered) {
    const pnl = dayPnL.get(l.date) ?? 0;
    if (l.emotionallyReady) {
      readyDays += 1;
      readyPnL = round2(readyPnL + pnl);
    } else {
      notReadyDays += 1;
      notReadyPnL = round2(notReadyPnL + pnl);
    }
  }

  return {
    totalLogs: ordered.length,
    avgConfidence: avg(ordered.map((l) => l.confidenceLevel)),
    avgFear: avg(ordered.map((l) => l.fearLevel)),
    avgGreed: avg(ordered.map((l) => l.greedLevel)),
    readyRate: pctTrue(ordered.map((l) => l.emotionallyReady)),
    strategyFollowRate: pctTrue(ordered.map((l) => l.followedStrategy)),
    riskFollowRate: pctTrue(ordered.map((l) => l.followedRiskManagement)),
    emotionalTradeRate: pctTrue(ordered.map((l) => l.tradedEmotionally)),
    totalImpulsiveTrades: ordered.reduce((s, l) => s + (l.impulsiveTradeCount || 0), 0),
    totalRevengeTrades: ordered.reduce((s, l) => s + (l.revengeTradeCount || 0), 0),
    performanceByEmotion: aggregateBy(closed, (t) => t.emotionalState || 'Unspecified'),
    performanceByReadiness: [
      {
        status: 'Emotionally Ready',
        days: readyDays,
        netPnL: readyPnL,
        avgPnL: readyDays > 0 ? round2(readyPnL / readyDays) : 0,
      },
      {
        status: 'Not Ready',
        days: notReadyDays,
        netPnL: notReadyPnL,
        avgPnL: notReadyDays > 0 ? round2(notReadyPnL / notReadyDays) : 0,
      },
    ].filter((x) => x.days > 0),
    trend: ordered.map((l) => ({
      date: l.date,
      confidence: l.confidenceLevel,
      fear: l.fearLevel,
      greed: l.greedLevel,
      dailyPnL: dayPnL.get(l.date) ?? 0,
    })),
  };
};
