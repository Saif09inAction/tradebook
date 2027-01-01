import {
  CurrencyCode,
  GeneratedReport,
  MistakeLog,
  ReportType,
  Trade,
} from './types.js';
import {
  analyzeMistakes,
  buildBehavioralBreakdown,
  buildMonthlyPnL,
  calculateDashboardMetrics,
  detectBehavioralPatterns,
} from './analytics.js';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
};

export const formatMoney = (value: number, currency: CurrencyCode = 'INR'): string => {
  const sym = CURRENCY_SYMBOLS[currency] ?? '₹';
  const abs = Math.abs(value);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const formatted = abs.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
};

export const generatePerformanceReport = (params: {
  userId: string;
  traderName: string;
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  allTrades: Trade[];
  mistakeLogs: MistakeLog[];
  startingCapital: number;
  currency: CurrencyCode;
  maxTradesPerDay?: number;
}): GeneratedReport => {
  const {
    userId,
    traderName,
    type,
    periodStart,
    periodEnd,
    allTrades,
    mistakeLogs,
    startingCapital,
    currency,
    maxTradesPerDay = 6,
  } = params;

  const priorTrades = allTrades.filter(
    (t) => t.tradeDate < periodStart && t.outcome !== 'Open',
  );
  const periodStartingBalance =
    startingCapital + priorTrades.reduce((sum, t) => sum + t.netPnL, 0);

  const periodTrades = allTrades.filter(
    (t) => t.tradeDate >= periodStart && t.tradeDate <= periodEnd,
  );
  const periodMistakes = mistakeLogs.filter(
    (m) => m.date >= periodStart && m.date <= periodEnd,
  );

  const metrics = calculateDashboardMetrics(periodTrades, periodStartingBalance);
  const breakdown = buildBehavioralBreakdown(periodTrades);
  const mistakeSummary = analyzeMistakes(periodMistakes, periodTrades);

  const closed = periodTrades.filter((t) => t.outcome !== 'Open');
  const tradesWithoutStopLoss = closed.filter((t) => !t.stopLoss || t.stopLoss <= 0).length;

  const dayCounts = new Map<string, number>();
  for (const t of closed) {
    dayCounts.set(t.tradeDate, (dayCounts.get(t.tradeDate) ?? 0) + 1);
  }
  const overtradingDays = Array.from(dayCounts.entries())
    .filter(([, count]) => count > maxTradesPerDay)
    .map(([date]) => date)
    .sort();

  const riskScorePenalty =
    (closed.length > 0 ? (tradesWithoutStopLoss / closed.length) * 40 : 0) +
    overtradingDays.length * 10 +
    (metrics.avgLossPerTrade > metrics.avgProfitPerTrade && metrics.losingTrades > 0 ? 15 : 0);
  const riskManagementScore =
    closed.length === 0 ? 100 : Math.max(0, Math.min(100, Math.round(100 - riskScorePenalty)));

  const mostProfitableInstrument =
    breakdown.byInstrument.length > 0
      ? {
          name: breakdown.byInstrument[0].name,
          netPnL: breakdown.byInstrument[0].netPnL,
          trades: breakdown.byInstrument[0].trades,
        }
      : null;
  const worstInstrument =
    breakdown.byInstrument.length > 1
      ? {
          name: breakdown.byInstrument[breakdown.byInstrument.length - 1].name,
          netPnL: breakdown.byInstrument[breakdown.byInstrument.length - 1].netPnL,
          trades: breakdown.byInstrument[breakdown.byInstrument.length - 1].trades,
        }
      : null;
  const bestStrategy =
    breakdown.byStrategy.length > 0
      ? {
          name: breakdown.byStrategy[0].name,
          netPnL: breakdown.byStrategy[0].netPnL,
          trades: breakdown.byStrategy[0].trades,
          winRate: breakdown.byStrategy[0].winRate,
        }
      : null;

  // Generate honest, data-backed personal feedback
  const firstName = traderName.split(' ')[0] || 'Trader';
  const periodLabel =
    type === 'daily'
      ? `on ${periodStart}`
      : `from ${periodStart} to ${periodEnd}`;
  const feedback: string[] = [];

  if (periodTrades.length === 0) {
    feedback.push(
      `${firstName}, no trades were recorded ${periodLabel}. Review your watchlist, update your market observations, and prepare your trading plan for the next session.`,
    );
  } else {
    feedback.push(
      `${firstName}, you executed ${metrics.totalTrades} trade(s) ${periodLabel}: ${metrics.winningTrades} winner(s), ${metrics.losingTrades} loser(s), and ${metrics.breakevenTrades} breakeven (${metrics.winRate}% win rate).`,
    );
    feedback.push(
      `Your net ${metrics.netPnL >= 0 ? 'profit' : 'loss'} was ${formatMoney(metrics.netPnL, currency)} after ${formatMoney(metrics.totalCharges, currency)} in brokerage and charges (Gross P/L: ${formatMoney(metrics.grossPnL, currency)}).`,
    );
    if (metrics.winningTrades > 0 && metrics.losingTrades > 0) {
      feedback.push(
        `Your average winning trade was ${formatMoney(metrics.avgProfitPerTrade, currency)}, while your average losing trade was ${formatMoney(metrics.avgLossPerTrade, currency)}.`,
      );
    }
    if (mistakeSummary.mostRepeated) {
      feedback.push(
        `Your most common mistake was "${mistakeSummary.mostRepeated.type}" (${mistakeSummary.mostRepeated.count} occurrence(s), estimated impact ${formatMoney(mistakeSummary.mostRepeated.financialImpact, currency)}).`,
      );
    }
    if (tradesWithoutStopLoss > 0) {
      feedback.push(
        `${tradesWithoutStopLoss} trade(s) were taken without a recorded stop loss. Always define your risk before entry.`,
      );
    }
    if (overtradingDays.length > 0) {
      feedback.push(
        `Overtrading detected on ${overtradingDays.length} session(s): ${overtradingDays.join(', ')}. Consider enforcing your max trades/day rule.`,
      );
    }
    if (mostProfitableInstrument && mostProfitableInstrument.netPnL > 0) {
      feedback.push(
        `Your top performing instrument was ${mostProfitableInstrument.name} (${formatMoney(mostProfitableInstrument.netPnL, currency)} across ${mostProfitableInstrument.trades} trade(s)).`,
      );
    }
  }

  const labelMap: Record<ReportType, string> = {
    daily: `Daily Report — ${periodStart}`,
    weekly: `Weekly Report — ${periodStart} to ${periodEnd}`,
    monthly: `Monthly Report — ${periodStart.slice(0, 7)}`,
    yearly: `Yearly Report — ${periodStart.slice(0, 4)}`,
  };

  return {
    id: `${type}_${periodStart}_${periodEnd}`,
    userId,
    type,
    periodStart,
    periodEnd,
    title: labelMap[type],
    summary: {
      totalTrades: metrics.totalTrades,
      openTrades: metrics.openTrades,
      winningTrades: metrics.winningTrades,
      losingTrades: metrics.losingTrades,
      breakevenTrades: metrics.breakevenTrades,
      totalProfit: metrics.totalProfit,
      totalLoss: metrics.totalLoss,
      grossPnL: metrics.grossPnL,
      netPnL: metrics.netPnL,
      totalBrokerage: metrics.totalBrokerage,
      totalCharges: metrics.totalCharges,
      winRate: metrics.winRate,
      avgWin: metrics.avgProfitPerTrade,
      avgLoss: metrics.avgLossPerTrade,
      profitFactor: metrics.profitFactor,
      expectancy: metrics.expectancy,
      closingBalance: metrics.currentBalance,
      startingBalance: metrics.startingCapital,
      maxDrawdown: metrics.maxDrawdown,
      avgRiskReward: metrics.avgRiskReward,
    },
    analysis: {
      bestTrade: metrics.biggestWinningTrade,
      worstTrade: metrics.biggestLosingTrade,
      mostProfitableInstrument,
      worstInstrument,
      bestStrategy,
      biggestMistake: mistakeSummary.highestImpact,
      mostCommonMistake: mistakeSummary.mostRepeated,
      riskManagementScore,
      tradesWithoutStopLoss,
      overtradingDays,
    },
    feedback,
    createdAt: new Date().toISOString(),
  };
};

export interface InsightAnswer {
  question: string;
  answer: string;
  highlights: Array<{ label: string; value: string; tone?: 'positive' | 'negative' | 'neutral' }>;
  evidenceCount: number;
  disclaimer: string;
}

/**
 * Deterministic journal analyst answering natural-language questions strictly
 * from recorded trades and mistake logs (never fabricates data or gives trade signals).
 */
export const answerInsightQuestion = (params: {
  question: string;
  trades: Trade[];
  mistakeLogs: MistakeLog[];
  startingCapital: number;
  currency: CurrencyCode;
  maxTradesPerDay?: number;
}): InsightAnswer => {
  const { question, trades, mistakeLogs, startingCapital, currency, maxTradesPerDay = 6 } = params;
  const q = question.toLowerCase();
  const disclaimer =
    'Calculated deterministically from your recorded TradeBook data. Journal analysis only — not financial advice.';

  if (trades.length === 0) {
    return {
      question,
      answer:
        'You do not have any recorded trades yet. Start logging trades in your Trade Journal so I can analyse your performance, mistakes, and habits accurately.',
      highlights: [{ label: 'Recorded Trades', value: '0', tone: 'neutral' }],
      evidenceCount: 0,
      disclaimer,
    };
  }

  const metrics = calculateDashboardMetrics(trades, startingCapital);
  const breakdown = buildBehavioralBreakdown(trades);
  const mistakes = analyzeMistakes(mistakeLogs, trades);
  const monthly = buildMonthlyPnL(trades);
  const patterns = detectBehavioralPatterns(trades, maxTradesPerDay);

  if (q.includes('why') && (q.includes('los') || q.includes('money') || q.includes('down'))) {
    const reasons: string[] = [];
    if (metrics.netPnL >= 0) {
      return {
        question,
        answer: `Across ${metrics.closedTrades} closed trade(s), you are actually net profitable at ${formatMoney(metrics.netPnL, currency)} (${metrics.winRate}% win rate). However, your losing trades totaled ${formatMoney(metrics.totalLoss, currency)} and total charges were ${formatMoney(metrics.totalCharges, currency)}.`,
        highlights: [
          { label: 'Net P/L', value: formatMoney(metrics.netPnL, currency), tone: 'positive' },
          { label: 'Total Losses', value: formatMoney(-metrics.totalLoss, currency), tone: 'negative' },
          { label: 'Total Charges', value: formatMoney(metrics.totalCharges, currency), tone: 'neutral' },
        ],
        evidenceCount: metrics.closedTrades,
        disclaimer,
      };
    }
    if (metrics.avgLossPerTrade > metrics.avgProfitPerTrade && metrics.losingTrades > 0) {
      reasons.push(
        `your average loss (${formatMoney(metrics.avgLossPerTrade, currency)}) exceeds your average win (${formatMoney(metrics.avgProfitPerTrade, currency)})`,
      );
    }
    if (mistakes.highestImpact) {
      reasons.push(
        `the mistake "${mistakes.highestImpact.type}" is linked to ${formatMoney(mistakes.highestImpact.financialImpact, currency)} in losses`,
      );
    }
    if (breakdown.byInstrument.length > 0) {
      const worst = breakdown.byInstrument[breakdown.byInstrument.length - 1];
      if (worst.netPnL < 0) {
        reasons.push(`${worst.name} is your biggest drag (${formatMoney(worst.netPnL, currency)})`);
      }
    }
    if (metrics.totalCharges > Math.abs(metrics.grossPnL) * 0.25 && metrics.totalCharges > 0) {
      reasons.push(
        `brokerage and charges (${formatMoney(metrics.totalCharges, currency)}) are consuming a large share of your results`,
      );
    }
    return {
      question,
      answer:
        reasons.length > 0
          ? `Your net loss is ${formatMoney(metrics.netPnL, currency)} across ${metrics.closedTrades} closed trade(s). Based on your records, the main contributors are: ${reasons.join('; ')}.`
          : `Your net loss is ${formatMoney(metrics.netPnL, currency)} across ${metrics.closedTrades} closed trade(s) with a ${metrics.winRate}% win rate.`,
      highlights: [
        { label: 'Net P/L', value: formatMoney(metrics.netPnL, currency), tone: 'negative' },
        { label: 'Win Rate', value: `${metrics.winRate}%`, tone: metrics.winRate >= 50 ? 'positive' : 'negative' },
        { label: 'Charges', value: formatMoney(metrics.totalCharges, currency), tone: 'neutral' },
      ],
      evidenceCount: metrics.closedTrades,
      disclaimer,
    };
  }

  if (q.includes('strateg')) {
    const best = breakdown.byStrategy[0];
    const worst =
      breakdown.byStrategy.length > 1
        ? breakdown.byStrategy[breakdown.byStrategy.length - 1]
        : null;
    if (!best) {
      return {
        question,
        answer: 'No closed trades with strategies recorded yet.',
        highlights: [],
        evidenceCount: 0,
        disclaimer,
      };
    }
    return {
      question,
      answer: `Your best performing strategy is "${best.name}" with ${formatMoney(best.netPnL, currency)} net P/L across ${best.trades} trade(s) (${best.winRate}% win rate).${worst && worst.name !== best.name ? ` Your weakest is "${worst.name}" at ${formatMoney(worst.netPnL, currency)} (${worst.winRate}% win rate).` : ''}`,
      highlights: [
        { label: 'Best Strategy', value: best.name, tone: 'positive' },
        { label: 'Best Net P/L', value: formatMoney(best.netPnL, currency), tone: best.netPnL >= 0 ? 'positive' : 'negative' },
        ...(worst && worst.name !== best.name
          ? [{ label: 'Weakest Strategy', value: `${worst.name} (${formatMoney(worst.netPnL, currency)})`, tone: worst.netPnL >= 0 ? 'neutral' as const : 'negative' as const }]
          : []),
      ],
      evidenceCount: metrics.closedTrades,
      disclaimer,
    };
  }

  if (q.includes('mistake') || q.includes('error')) {
    if (!mistakes.mostRepeated) {
      return {
        question,
        answer:
          'You have no logged mistakes yet. Tag mistakes on trades or in the Mistake Tracker so I can measure their exact financial impact.',
        highlights: [{ label: 'Total Mistakes', value: '0', tone: 'positive' }],
        evidenceCount: trades.length,
        disclaimer,
      };
    }
    return {
      question,
      answer: `You have recorded ${mistakes.totalMistakes} mistake occurrence(s) with an estimated financial impact of ${formatMoney(mistakes.totalFinancialImpact, currency)}. Most repeated: "${mistakes.mostRepeated.type}" (${mistakes.mostRepeated.count}×). Highest cost: "${mistakes.highestImpact?.type}" (${formatMoney(mistakes.highestImpact?.financialImpact ?? 0, currency)}).`,
      highlights: [
        { label: 'Total Mistakes', value: String(mistakes.totalMistakes), tone: 'negative' },
        { label: 'Financial Impact', value: formatMoney(mistakes.totalFinancialImpact, currency), tone: 'negative' },
        { label: 'Improvement Score', value: `${mistakes.improvementScore}/100`, tone: mistakes.improvementScore >= 70 ? 'positive' : 'negative' },
      ],
      evidenceCount: mistakes.totalMistakes,
      disclaimer,
    };
  }

  if (q.includes('instrument') || q.includes('stock') || q.includes('symbol')) {
    const best = breakdown.byInstrument[0];
    const worst =
      breakdown.byInstrument.length > 1
        ? breakdown.byInstrument[breakdown.byInstrument.length - 1]
        : null;
    if (!best) {
      return {
        question,
        answer: 'No closed instrument records available yet.',
        highlights: [],
        evidenceCount: 0,
        disclaimer,
      };
    }
    return {
      question,
      answer: `Your highest profit instrument is ${best.name} (${formatMoney(best.netPnL, currency)} across ${best.trades} trade(s), ${best.winRate}% win rate).${worst && worst.name !== best.name ? ` Lowest performing: ${worst.name} (${formatMoney(worst.netPnL, currency)}).` : ''}`,
      highlights: [
        { label: 'Top Instrument', value: best.name, tone: 'positive' },
        { label: 'Net P/L', value: formatMoney(best.netPnL, currency), tone: best.netPnL >= 0 ? 'positive' : 'negative' },
        { label: 'Win Rate', value: `${best.winRate}%`, tone: 'neutral' },
      ],
      evidenceCount: metrics.closedTrades,
      disclaimer,
    };
  }

  if (q.includes('overtrad')) {
    const ot = patterns.find((p) => p.category === 'overtrading');
    return {
      question,
      answer: ot
        ? `${ot.evidence} ${ot.recommendation}`
        : `No overtrading detected against your threshold of ${maxTradesPerDay} trades per day across your recorded history.`,
      highlights: [
        { label: 'Daily Limit', value: `${maxTradesPerDay} trades`, tone: 'neutral' },
        { label: 'Status', value: ot ? 'Detected' : 'Within Limit', tone: ot ? 'negative' : 'positive' },
      ],
      evidenceCount: metrics.closedTrades,
      disclaimer,
    };
  }

  if (q.includes('brokerage') || q.includes('charge') || q.includes('fee')) {
    return {
      question,
      answer: `You have paid ${formatMoney(metrics.totalBrokerage, currency)} in brokerage and ${formatMoney(metrics.totalOtherCharges, currency)} in other charges — a total of ${formatMoney(metrics.totalCharges, currency)} across ${metrics.totalTrades} trade(s). Gross P/L: ${formatMoney(metrics.grossPnL, currency)} → Net P/L: ${formatMoney(metrics.netPnL, currency)}.`,
      highlights: [
        { label: 'Brokerage', value: formatMoney(metrics.totalBrokerage, currency), tone: 'neutral' },
        { label: 'Other Charges', value: formatMoney(metrics.totalOtherCharges, currency), tone: 'neutral' },
        { label: 'Total Charges', value: formatMoney(metrics.totalCharges, currency), tone: 'negative' },
      ],
      evidenceCount: metrics.totalTrades,
      disclaimer,
    };
  }

  if (q.includes('improv') || q.includes('last month') || q.includes('compare')) {
    if (monthly.length < 2) {
      return {
        question,
        answer:
          monthly.length === 1
            ? `You only have data for ${monthly[0].month} (${formatMoney(monthly[0].netPnL, currency)}, ${monthly[0].winRate}% win rate). Keep journaling to unlock month-over-month comparisons.`
            : 'Insufficient monthly history to compare performance yet.',
        highlights: [],
        evidenceCount: metrics.closedTrades,
        disclaimer,
      };
    }
    const curr = monthly[monthly.length - 1];
    const prev = monthly[monthly.length - 2];
    const pnlDiff = curr.netPnL - prev.netPnL;
    const wrDiff = Math.round((curr.winRate - prev.winRate) * 100) / 100;
    return {
      question,
      answer: `Comparing ${curr.month} vs ${prev.month}: Net P/L moved from ${formatMoney(prev.netPnL, currency)} to ${formatMoney(curr.netPnL, currency)} (${pnlDiff >= 0 ? '+' : ''}${formatMoney(pnlDiff, currency)}). Win rate changed from ${prev.winRate}% to ${curr.winRate}% (${wrDiff >= 0 ? '+' : ''}${wrDiff}%).`,
      highlights: [
        { label: `${curr.month} P/L`, value: formatMoney(curr.netPnL, currency), tone: curr.netPnL >= 0 ? 'positive' : 'negative' },
        { label: `${prev.month} P/L`, value: formatMoney(prev.netPnL, currency), tone: prev.netPnL >= 0 ? 'positive' : 'negative' },
        { label: 'Win Rate Change', value: `${wrDiff >= 0 ? '+' : ''}${wrDiff}%`, tone: wrDiff >= 0 ? 'positive' : 'negative' },
      ],
      evidenceCount: curr.trades + prev.trades,
      disclaimer,
    };
  }

  if (q.includes('day') && (q.includes('profit') || q.includes('best') || q.includes('which'))) {
    const bestDay = breakdown.byDayOfWeek[0];
    if (!bestDay) {
      return {
        question,
        answer: 'Not enough closed trades to evaluate weekday performance.',
        highlights: [],
        evidenceCount: 0,
        disclaimer,
      };
    }
    return {
      question,
      answer: `Your most profitable weekday is ${bestDay.name} with ${formatMoney(bestDay.netPnL, currency)} across ${bestDay.trades} trade(s) (${bestDay.winRate}% win rate). Your single best date was ${metrics.bestTradingDay?.date ?? 'N/A'} (${metrics.bestTradingDay ? formatMoney(metrics.bestTradingDay.netPnL, currency) : 'N/A'}).`,
      highlights: [
        { label: 'Best Weekday', value: bestDay.name, tone: 'positive' },
        { label: 'Weekday P/L', value: formatMoney(bestDay.netPnL, currency), tone: bestDay.netPnL >= 0 ? 'positive' : 'negative' },
        { label: 'Best Single Day', value: metrics.bestTradingDay?.date ?? '—', tone: 'neutral' },
      ],
      evidenceCount: metrics.closedTrades,
      disclaimer,
    };
  }

  // Default: monthly win rate & comprehensive summary
  const latestMonth = monthly[monthly.length - 1];
  return {
    question,
    answer: `Summary across ${metrics.closedTrades} closed trade(s): Win Rate is ${metrics.winRate}%, Net P/L is ${formatMoney(metrics.netPnL, currency)}, Profit Factor is ${metrics.profitFactor ?? '∞'}, and Total Charges are ${formatMoney(metrics.totalCharges, currency)}.${latestMonth ? ` In ${latestMonth.month}, your win rate is ${latestMonth.winRate}% (${formatMoney(latestMonth.netPnL, currency)}).` : ''}`,
    highlights: [
      { label: 'Net P/L', value: formatMoney(metrics.netPnL, currency), tone: metrics.netPnL >= 0 ? 'positive' : 'negative' },
      { label: 'Win Rate', value: `${metrics.winRate}%`, tone: metrics.winRate >= 50 ? 'positive' : 'negative' },
      { label: 'Profit Factor', value: metrics.profitFactor === null ? '∞' : String(metrics.profitFactor), tone: 'neutral' },
    ],
    evidenceCount: metrics.closedTrades,
    disclaimer,
  };
};
