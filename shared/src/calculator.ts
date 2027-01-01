import {
  BrokerageConfig,
  PnLCalculationInput,
  PnLCalculationResult,
  TradeOutcome,
  TradeSegment,
  TradeSide,
} from './types.js';
import { DEFAULT_BROKERAGE_CONFIG } from './schemas.js';

const round2 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

/**
 * Returns whether the instrument segment uses contract lot sizes.
 */
export const isDerivativeSegment = (segment: TradeSegment): boolean =>
  segment === 'Options' || segment === 'Futures';

/**
 * Calculates brokerage & statutory transaction charges from a configurable schedule.
 * Supports flat-per-order, percentage of turnover, per-lot fees, or manual mode.
 */
export const estimateCharges = (params: {
  buyTurnover: number;
  sellTurnover: number;
  quantity: number;
  lotSize: number;
  segment: TradeSegment;
  orderCount?: number;
  config?: BrokerageConfig;
}): {
  brokerage: number;
  otherCharges: number;
  stt: number;
  exchangeCharges: number;
  sebiCharges: number;
  gst: number;
  stampDuty: number;
} => {
  const cfg = params.config ?? DEFAULT_BROKERAGE_CONFIG;
  const totalTurnover = params.buyTurnover + params.sellTurnover;
  const orders = params.orderCount ?? (params.sellTurnover > 0 && params.buyTurnover > 0 ? 2 : 1);

  let brokerage = 0;
  if (cfg.mode === 'flat_per_order') {
    brokerage = cfg.flatPerOrder * orders;
  } else if (cfg.mode === 'percentage') {
    brokerage = totalTurnover * (cfg.percentageRate / 100);
  } else if (cfg.mode === 'per_lot') {
    const lots = params.lotSize > 0 ? params.quantity / params.lotSize : params.quantity;
    brokerage = cfg.perLotFee * lots * orders;
  }

  // STT applies primarily on sell side for Intraday/Options/Futures, both sides for delivery Equity
  const sttBase =
    params.segment === 'Equity' || params.segment === 'Swing Trading'
      ? totalTurnover
      : params.sellTurnover;
  const stt = sttBase * (cfg.sttRatePct / 100);
  const exchangeCharges = totalTurnover * (cfg.exchangeChargePct / 100);
  const sebiCharges = totalTurnover * (cfg.sebiChargePct / 100);
  const gst = (brokerage + exchangeCharges + sebiCharges) * (cfg.gstPct / 100);
  const stampDuty = params.buyTurnover * (cfg.stampDutyPct / 100);

  const otherCharges = round2(stt + exchangeCharges + sebiCharges + gst + stampDuty);
  return {
    brokerage: round2(brokerage),
    otherCharges,
    stt: round2(stt),
    exchangeCharges: round2(exchangeCharges),
    sebiCharges: round2(sebiCharges),
    gst: round2(gst),
    stampDuty: round2(stampDuty),
  };
};

/**
 * Deterministic risk-reward ratio calculator from entry, target, and stop-loss.
 */
export const calculateRiskReward = (
  side: TradeSide,
  entryPrice: number,
  targetPrice?: number | null,
  stopLoss?: number | null,
): number | null => {
  if (!entryPrice || entryPrice <= 0 || !targetPrice || !stopLoss) return null;

  const reward = side === 'BUY' ? targetPrice - entryPrice : entryPrice - targetPrice;
  const risk = side === 'BUY' ? entryPrice - stopLoss : stopLoss - entryPrice;

  if (risk <= 0 || reward <= 0) return null;
  return round2(reward / risk);
};

/**
 * Deterministic P/L calculator supporting:
 * - BUY & SELL trades
 * - Equity / Intraday / Swing / Scalping / Options / Futures (with contract lotSize)
 * - Partial exits (weighted average exit calculation)
 * - Configurable brokerage & statutory charges OR manual charges
 * - Open trades (exitPrice = null)
 */
export const calculateTradePnL = (input: PnLCalculationInput): PnLCalculationResult => {
  const lotSize = input.lotSize && input.lotSize > 0 ? input.lotSize : 1;
  // For Options/Futures, if caller passes units directly with lotSize, effectiveQuantity = quantity * lotSize
  const effectiveQuantity = isDerivativeSegment(input.segment)
    ? input.quantity * lotSize
    : input.quantity;

  const capitalUsed = round2(input.entryPrice * effectiveQuantity);

  let weightedExitPrice: number | null = null;
  let grossPnL = 0;
  let closedEffectiveQty = 0;
  let orderCount = 1; // entry order

  const validPartials = (input.partialExits ?? []).filter(
    (p) => p.price > 0 && p.quantity > 0,
  );

  if (validPartials.length > 0) {
    let exitValueSum = 0;
    let partialUnitsSum = 0;
    for (const p of validPartials) {
      const pUnits = isDerivativeSegment(input.segment) ? p.quantity * lotSize : p.quantity;
      exitValueSum += p.price * pUnits;
      partialUnitsSum += pUnits;
      orderCount += 1;
    }
    // If an overall exitPrice is also supplied for remaining qty, include the remainder
    const remainingUnits = Math.max(0, effectiveQuantity - partialUnitsSum);
    if (remainingUnits > 0 && input.exitPrice && input.exitPrice > 0) {
      exitValueSum += input.exitPrice * remainingUnits;
      closedEffectiveQty = effectiveQuantity;
      orderCount += 1;
    } else {
      closedEffectiveQty = Math.min(effectiveQuantity, partialUnitsSum);
    }

    weightedExitPrice = closedEffectiveQty > 0 ? round2(exitValueSum / closedEffectiveQty) : null;
    if (weightedExitPrice !== null) {
      grossPnL =
        input.side === 'BUY'
          ? (weightedExitPrice - input.entryPrice) * closedEffectiveQty
          : (input.entryPrice - weightedExitPrice) * closedEffectiveQty;
    }
  } else if (input.exitPrice !== null && input.exitPrice !== undefined && input.exitPrice > 0) {
    weightedExitPrice = round2(input.exitPrice);
    closedEffectiveQty = effectiveQuantity;
    orderCount = 2;
    grossPnL =
      input.side === 'BUY'
        ? (weightedExitPrice - input.entryPrice) * effectiveQuantity
        : (input.entryPrice - weightedExitPrice) * effectiveQuantity;
  }

  grossPnL = round2(grossPnL);

  const entryTurnover = input.entryPrice * effectiveQuantity;
  const exitTurnover = weightedExitPrice !== null ? weightedExitPrice * closedEffectiveQty : 0;
  const buyTurnover = input.side === 'BUY' ? entryTurnover : exitTurnover;
  const sellTurnover = input.side === 'BUY' ? exitTurnover : entryTurnover;

  let brokerage = round2(input.brokerage ?? 0);
  let otherCharges = round2(input.otherCharges ?? 0);
  let chargeBreakdown = {
    brokerage,
    stt: 0,
    exchangeCharges: 0,
    sebiCharges: 0,
    gst: 0,
    stampDuty: 0,
  };

  if (input.autoCalculateCharges && input.brokerageConfig) {
    const estimated = estimateCharges({
      buyTurnover,
      sellTurnover,
      quantity: effectiveQuantity,
      lotSize,
      segment: input.segment,
      orderCount,
      config: input.brokerageConfig,
    });
    brokerage = estimated.brokerage;
    otherCharges = estimated.otherCharges;
    chargeBreakdown = {
      brokerage: estimated.brokerage,
      stt: estimated.stt,
      exchangeCharges: estimated.exchangeCharges,
      sebiCharges: estimated.sebiCharges,
      gst: estimated.gst,
      stampDuty: estimated.stampDuty,
    };
  }

  // Add per-partial exit charges if entered manually
  const partialExtraCharges = round2(
    validPartials.reduce((sum, p) => sum + (p.charges && p.charges > 0 ? p.charges : 0), 0),
  );
  if (!input.autoCalculateCharges && partialExtraCharges > 0) {
    otherCharges = round2(otherCharges + partialExtraCharges);
  }

  const totalCharges = round2(brokerage + otherCharges);
  const netPnL =
    weightedExitPrice !== null ? round2(grossPnL - totalCharges) : round2(-totalCharges);

  const returnPct = capitalUsed > 0 && weightedExitPrice !== null
    ? round2((netPnL / capitalUsed) * 100)
    : 0;

  let plannedRiskAmount: number | null = null;
  if (input.stopLoss && input.stopLoss > 0) {
    const riskPerUnit =
      input.side === 'BUY'
        ? input.entryPrice - input.stopLoss
        : input.stopLoss - input.entryPrice;
    if (riskPerUnit > 0) {
      plannedRiskAmount = round2(riskPerUnit * effectiveQuantity);
    }
  }

  const riskRewardRatio = calculateRiskReward(
    input.side,
    input.entryPrice,
    input.targetPrice,
    input.stopLoss,
  );

  let outcome: TradeOutcome = 'Open';
  if (weightedExitPrice !== null) {
    if (netPnL > 0.01) outcome = 'Profit';
    else if (netPnL < -0.01) outcome = 'Loss';
    else outcome = 'Breakeven';
  }

  return {
    effectiveQuantity,
    capitalUsed,
    weightedExitPrice,
    grossPnL,
    brokerage,
    otherCharges,
    totalCharges,
    netPnL,
    returnPct,
    riskRewardRatio,
    plannedRiskAmount,
    outcome,
    chargeBreakdown,
  };
};
