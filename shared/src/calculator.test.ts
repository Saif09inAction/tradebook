import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTradePnL,
  calculateRiskReward,
  calculateDashboardMetrics,
  answerInsightQuestion,
  analyzeMistakes,
  type Trade,
} from './index.js';

test('BUY equity intraday trade calculates exact Gross/Net P/L and R:R', () => {
  const res = calculateTradePnL({
    side: 'BUY',
    entryPrice: 100,
    exitPrice: 112,
    quantity: 50,
    lotSize: 1,
    targetPrice: 115,
    stopLoss: 95,
    segment: 'Intraday',
    brokerage: 40,
    otherCharges: 12.5,
  });

  assert.equal(res.effectiveQuantity, 50);
  assert.equal(res.capitalUsed, 5000);
  assert.equal(res.grossPnL, 600);
  assert.equal(res.netPnL, 547.5);
  assert.equal(res.returnPct, 10.95);
  assert.equal(res.riskRewardRatio, 3);
  assert.equal(res.plannedRiskAmount, 250);
  assert.equal(res.outcome, 'Profit');
});

test('SELL short trade calculates profit when exit is lower than entry', () => {
  const res = calculateTradePnL({
    side: 'SELL',
    entryPrice: 500,
    exitPrice: 480,
    quantity: 10,
    segment: 'Intraday',
    brokerage: 20,
    otherCharges: 5,
  });

  assert.equal(res.grossPnL, 200);
  assert.equal(res.netPnL, 175);
  assert.equal(res.outcome, 'Profit');
});

test('Options trade accounts for contract lot size properly', () => {
  const res = calculateTradePnL({
    side: 'BUY',
    entryPrice: 120,
    exitPrice: 150,
    quantity: 2, // 2 lots
    lotSize: 75, // NIFTY lot size
    segment: 'Options',
    brokerage: 40,
    otherCharges: 35,
  });

  assert.equal(res.effectiveQuantity, 150);
  assert.equal(res.capitalUsed, 18000);
  assert.equal(res.grossPnL, 4500);
  assert.equal(res.netPnL, 4425);
  assert.equal(res.outcome, 'Profit');
});

test('Partial exits compute weighted average exit price accurately', () => {
  const res = calculateTradePnL({
    side: 'BUY',
    entryPrice: 100,
    exitPrice: 120, // remainder 50 units
    quantity: 100,
    segment: 'Equity',
    partialExits: [{ id: 'p1', price: 110, quantity: 50 }],
    brokerage: 20,
    otherCharges: 0,
  });

  assert.equal(res.weightedExitPrice, 115);
  assert.equal(res.grossPnL, 1500);
  assert.equal(res.netPnL, 1480);
});

test('Risk/reward handles invalid stops cleanly', () => {
  assert.equal(calculateRiskReward('BUY', 100, 120, 105), null);
  assert.equal(calculateRiskReward('SELL', 100, 80, 110), 2);
});

test('Dashboard metrics & insights compute from real trades without fabrication', () => {
  const base: Omit<Trade, 'id' | 'tradeDate' | 'grossPnL' | 'netPnL' | 'outcome' | 'mistakes'> = {
    userId: 'u1',
    instrument: 'RELIANCE',
    symbol: 'RELIANCE',
    exchange: 'NSE',
    segment: 'Intraday',
    strategy: 'Breakout',
    side: 'BUY',
    entryPrice: 2500,
    exitPrice: 2550,
    quantity: 10,
    lotSize: 1,
    capitalUsed: 25000,
    brokerage: 40,
    otherCharges: 10,
    returnPct: 1.8,
    riskRewardRatio: 2,
    plannedRiskAmount: 250,
    stopLoss: 2475,
    attachments: [],
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:00:00Z',
  };

  const trades: Trade[] = [
    { ...base, id: 't1', tradeDate: '2026-01-05', grossPnL: 500, netPnL: 450, outcome: 'Profit', mistakes: [] },
    { ...base, id: 't2', tradeDate: '2026-01-06', grossPnL: 1000, netPnL: 950, outcome: 'Profit', mistakes: [] },
    { ...base, id: 't3', tradeDate: '2026-01-07', grossPnL: -300, netPnL: -350, outcome: 'Loss', mistakes: ['FOMO entry'] },
  ];

  const metrics = calculateDashboardMetrics(trades, 100000);
  assert.equal(metrics.totalTrades, 3);
  assert.equal(metrics.winningTrades, 2);
  assert.equal(metrics.losingTrades, 1);
  assert.equal(metrics.netPnL, 1050);
  assert.equal(metrics.currentBalance, 101050);
  assert.equal(metrics.winRate, 66.67);
  assert.equal(metrics.maxDrawdown, 350);

  const mistakeSummary = analyzeMistakes([], trades);
  assert.equal(mistakeSummary.mostRepeated?.type, 'FOMO entry');
  assert.equal(mistakeSummary.totalFinancialImpact, 350);

  const insight = answerInsightQuestion({
    question: 'What is my biggest trading mistake?',
    trades,
    mistakeLogs: [],
    startingCapital: 100000,
    currency: 'INR',
  });
  assert.ok(insight.answer.includes('FOMO entry'));
});
