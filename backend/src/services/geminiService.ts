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

export const isGeminiEnabled = (): boolean => Boolean(env.GEMINI_API_KEY?.trim());

const callGemini = async (systemPrompt: string, userPrompt: string): Promise<string | null> => {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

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
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 600,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    clearTimeout(timer);

    if (!res.ok) {
      console.warn(`[Gemini] API responded ${res.status} — falling back to deterministic engine.`);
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
  if (!isGeminiEnabled() || params.trades.length === 0) {
    return { ...params.baseAnswer, aiEnhanced: false };
  }

  const metrics = calculateDashboardMetrics(params.trades, params.startingCapital);
  const breakdown = buildBehavioralBreakdown(params.trades);
  const mistakes = analyzeMistakes(params.mistakeLogs, params.trades);
  const monthly = buildMonthlyPnL(params.trades);
  const patterns = detectBehavioralPatterns(params.trades, params.maxTradesPerDay ?? 6);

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

  const systemPrompt =
    'You are a strict, objective trading journal analyst inside Zahid TradeBook. ' +
    'Answer ONLY using the provided JSON statistics. Never invent numbers, never predict markets, and never give buy/sell trade signals or financial advice. ' +
    'Write concisely (3–5 clear sentences), referencing exact figures and giving one practical discipline-focused takeaway.';

  const userPrompt =
    `Question: ${params.question}\n\n` +
    `Baseline deterministic answer: ${params.baseAnswer.answer}\n\n` +
    `Anonymized trading statistics:\n${JSON.stringify(statsSnapshot)}`;

  const aiText = await callGemini(systemPrompt, userPrompt);
  if (!aiText) {
    return { ...params.baseAnswer, aiEnhanced: false };
  }

  return {
    ...params.baseAnswer,
    answer: aiText,
    disclaimer:
      'Enhanced by Gemini AI using verified deterministic statistics. Journal analysis only — not financial advice.',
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
