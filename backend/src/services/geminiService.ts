import {
  analyzeMistakes,
  buildBehavioralBreakdown,
  buildMonthlyPnL,
  calculateDashboardMetrics,
  detectBehavioralPatterns,
  type CurrencyCode,
  type GeneratedReport,
  type InsightAnswer,
  type MistakeLog,
  type Trade,
} from '@tradebook/shared';
import { env } from '../config/env.js';
import { fetchLiveMarketContextForQuestion } from './marketDataService.js';
import { getPlatformConfig } from './platformService.js';

export const isGeminiEnabled = (): boolean => Boolean(env.GEMINI_API_KEY?.trim());

const callGemini = async (systemPrompt: string, userPrompt: string): Promise<string | null> => {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Only pass thinkingConfig on models that require bounding thinking tokens
  const generationConfig: Record<string, unknown> = {
    temperature: 0.35,
    maxOutputTokens: 600,
  };
  if (!model.includes('lite')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig,
      }),
    });

    clearTimeout(timer);

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.warn(`[Gemini] API responded ${res.status}: ${errBody.slice(0, 300)}`);
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('')
      .trim();

    return text || null;
  } catch (err) {
    console.warn('[Gemini] Request failed — falling back to deterministic engine:', err instanceof Error ? err.message : err);
    return null;
  }
};

/**
 * Enhances a deterministic Trading Insights answer with Gemini natural-language coaching.
 * PRIVACY: Sends ONLY anonymized aggregate metrics — never names, phones, emails, UIDs, or raw notes.
 */
export const enhanceInsightWithGemini = async (params: {
  question: string;
  baseAnswer: InsightAnswer;
  trades: Trade[];
  mistakeLogs: MistakeLog[];
  startingCapital: number;
  currency: CurrencyCode;
  maxTradesPerDay?: number;
}): Promise<InsightAnswer & { aiEnhanced?: boolean }> => {
  const cfg = await getPlatformConfig().catch(() => null);
  if (cfg && !cfg.aiInsightsEnabled) {
    return { ...params.baseAnswer, aiEnhanced: false };
  }
  if (!isGeminiEnabled() || params.trades.length === 0) {
    return { ...params.baseAnswer, aiEnhanced: false };
  }

  const [metrics, breakdown, mistakes, monthly, patterns, liveMarket] = await Promise.all([
    Promise.resolve(calculateDashboardMetrics(params.trades, params.startingCapital)),
    Promise.resolve(buildBehavioralBreakdown(params.trades)),
    Promise.resolve(analyzeMistakes(params.mistakeLogs, params.trades)),
    Promise.resolve(buildMonthlyPnL(params.trades)),
    Promise.resolve(detectBehavioralPatterns(params.trades, params.maxTradesPerDay ?? 6)),
    cfg && !cfg.liveMarketQuotesEnabled
      ? Promise.resolve(null)
      : fetchLiveMarketContextForQuestion(params.question),
  ]);

  // Strictly anonymized statistical context
  const statsSnapshot = {
    currency: params.currency,
    closedTrades: metrics.closedTrades,
    openTrades: metrics.openTrades,
    winRatePct: metrics.winRate,
    grossPnL: metrics.grossPnL,
    netPnL: metrics.netPnL,
    totalBrokerageAndCharges: metrics.totalCharges,
    avgWin: metrics.avgProfitPerTrade,
    avgLoss: metrics.avgLossPerTrade,
    profitFactor: metrics.profitFactor,
    expectancy: metrics.expectancy,
    avgRiskReward: metrics.avgRiskReward,
    maxDrawdown: metrics.maxDrawdown,
    topStrategies: breakdown.byStrategy.slice(0, 5).map((s) => ({
      name: s.name,
      trades: s.trades,
      winRate: s.winRate,
      netPnL: s.netPnL,
    })),
    topInstruments: breakdown.byInstrument.slice(0, 5).map((i) => ({
      name: i.name,
      trades: i.trades,
      winRate: i.winRate,
      netPnL: i.netPnL,
    })),
    byWeekday: breakdown.byDayOfWeek.map((d) => ({
      day: d.name,
      trades: d.trades,
      winRate: d.winRate,
      netPnL: d.netPnL,
    })),
    mistakes: {
      totalCount: mistakes.totalMistakes,
      totalFinancialImpact: mistakes.totalFinancialImpact,
      improvementScore: mistakes.improvementScore,
      topMistakes: mistakes.breakdown.slice(0, 5),
    },
    recentMonths: monthly.slice(-4),
    detectedPatterns: patterns.map((p) => ({ title: p.title, evidence: p.evidence })),
  };

  const currencySymbol =
    params.currency === 'INR'
      ? '₹'
      : params.currency === 'USD'
        ? '$'
        : params.currency === 'EUR'
          ? '€'
          : params.currency === 'GBP'
            ? '£'
            : `${params.currency} `;

  const systemPrompt =
    'You are an objective, intelligent trading journal assistant inside Trade Book. ' +
    `Always format the user's personal P/L using ${currencySymbol} (${params.currency}), never another currency symbol. ` +
    'For questions about the user\'s trading performance, mistakes, strategies, or P/L, strictly use the provided JSON journal statistics and never invent personal trade numbers. ' +
    'When live market quote data is provided in the prompt, use those exact latest prices, changes, day high/low, and market timestamps — do NOT say you lack live market prices when quotes are provided! ' +
    'For general market or stock questions where quotes were not found, give a clear, honest educational answer. ' +
    'Never give buy/sell trade signals or financial advice. Keep answers crisp, structured, and concise (3–6 sentences).';

  const marketSection = liveMarket
    ? `\n\nLatest market data (fetched ${liveMarket.fetchedAt}):\n${JSON.stringify(liveMarket)}`
    : '';

  const userPrompt =
    `Question: ${params.question}\n\n` +
    `Baseline deterministic answer: ${params.baseAnswer.answer}\n\n` +
    `Anonymized trading statistics:\n${JSON.stringify(statsSnapshot)}` +
    marketSection;

  const aiText = await callGemini(systemPrompt, userPrompt);
  if (!aiText) {
    return { ...params.baseAnswer, aiEnhanced: false };
  }

  const liveHighlights =
    liveMarket && liveMarket.quotes.length > 0
      ? liveMarket.quotes.slice(0, 3).map((q) => {
          const sym = q.currency === 'INR' ? '₹' : q.currency === 'USD' ? '$' : `${q.currency} `;
          const chg = q.changePct !== null ? ` (${q.changePct >= 0 ? '+' : ''}${q.changePct}%)` : '';
          return {
            label: q.symbol,
            value: `${sym}${q.price.toLocaleString()}${chg}`,
            tone: (q.changePct ?? 0) > 0 ? ('positive' as const) : (q.changePct ?? 0) < 0 ? ('negative' as const) : ('neutral' as const),
          };
        })
      : [];

  return {
    ...params.baseAnswer,
    answer: aiText,
    highlights: liveHighlights.length > 0 ? liveHighlights : params.baseAnswer.highlights,
    disclaimer:
      liveMarket && liveMarket.quotes.length > 0
        ? 'Enhanced by Gemini AI with live market quotes (free public feed; may be briefly delayed). Not financial advice.'
        : 'Enhanced by Gemini AI using verified deterministic statistics. Journal analysis only — not financial advice.',
    aiEnhanced: true,
  };
};

/**
 * Optionally adds an executive Gemini coaching paragraph to generated performance reports.
 * Never alters deterministic summary numbers.
 */
export const enhanceReportFeedbackWithGemini = async (
  report: GeneratedReport,
  currency: CurrencyCode,
): Promise<string[] | null> => {
  const cfg = await getPlatformConfig().catch(() => null);
  if (cfg && !cfg.aiInsightsEnabled) return null;
  if (!isGeminiEnabled() || report.summary.totalTrades === 0) return null;

  const anonymizedReport = {
    type: report.type,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    currency,
    summary: report.summary,
    analysis: report.analysis,
  };

  const systemPrompt =
    'You are an objective trading journal coach. Write 2–3 concise, actionable bullet points based strictly on the provided anonymized report JSON. ' +
    'Do not fabricate stats, do not give buy/sell signals, and output plain sentences separated by newlines (no markdown bullets or headings).';

  const aiText = await callGemini(systemPrompt, JSON.stringify(anonymizedReport));
  if (!aiText) return null;

  const lines = aiText
    .split('\n')
    .map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter((l) => l.length > 10)
    .slice(0, 4);

  return lines.length > 0 ? lines : null;
};
