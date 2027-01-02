import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Calculator,
  Save,
  ArrowLeft,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import {
  DEFAULT_BROKERAGE_CONFIG,
  DEFAULT_STRATEGIES,
  EMOTIONAL_STATES,
  EXCHANGE_OPTIONS,
  MARKET_CONDITIONS,
  MISTAKE_TYPES,
  SEGMENT_OPTIONS,
  calculateTradePnL,
  isDerivativeSegment,
  type Exchange,
  type PartialExit,
  type Trade,
  type TradeAttachment,
  type TradeSegment,
  type TradeSide,
} from '@tradebook/shared';
import { ApiError, apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency, todayISO } from '@/lib/utils';
import { ScreenshotUploader } from '@/components/shared/ScreenshotUploader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SelectNative } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

export const AddTradePage: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { settings, refreshBalance } = useAuth();

  const isEdit = Boolean(id);
  const currency = settings?.currency ?? 'INR';
  const strategies = settings?.strategies?.length ? settings.strategies : DEFAULT_STRATEGIES;
  const brokerageConfig = settings?.defaultBrokerage ?? DEFAULT_BROKERAGE_CONFIG;

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const errClass = (key: string) =>
    fieldErrors[key] ? 'border-red-500/70 focus-visible:border-red-500 focus-visible:ring-red-500/40' : '';

  const FieldErr: React.FC<{ name: string }> = ({ name }) =>
    fieldErrors[name] ? (
      <p className="text-[11px] text-red-400 mt-1">{fieldErrors[name]}</p>
    ) : null;

  // Form state
  const [tradeDate, setTradeDate] = useState(searchParams.get('date') || todayISO());
  const [entryTime, setEntryTime] = useState('');
  const [exitTime, setExitTime] = useState('');
  const [instrument, setInstrument] = useState(searchParams.get('instrument') || '');
  const [symbol, setSymbol] = useState(searchParams.get('symbol') || '');
  const [exchange, setExchange] = useState<Exchange>(
    (searchParams.get('exchange') as Exchange) || settings?.defaultExchange || 'NSE',
  );
  const [segment, setSegment] = useState<TradeSegment>(
    (searchParams.get('segment') as TradeSegment) || settings?.defaultSegment || 'Intraday',
  );
  const [strategy, setStrategy] = useState(strategies[0] || 'Price Action');
  const [side, setSide] = useState<TradeSide>(
    (searchParams.get('side') as TradeSide) || 'BUY',
  );

  const [entryPrice, setEntryPrice] = useState(searchParams.get('entry') || '');
  const [exitPrice, setExitPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [lotSize, setLotSize] = useState('1');
  const [targetPrice, setTargetPrice] = useState(searchParams.get('target') || '');
  const [stopLoss, setStopLoss] = useState(searchParams.get('sl') || '');

  const [autoCharges, setAutoCharges] = useState(brokerageConfig.autoCalculate);
  const [brokerage, setBrokerage] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [partialExits, setPartialExits] = useState<PartialExit[]>([]);

  const [entryReason, setEntryReason] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [marketConditions, setMarketConditions] = useState('');
  const [tradeSetup, setTradeSetup] = useState(searchParams.get('setup') || '');
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [emotionalState, setEmotionalState] = useState('Calm & Focused');
  const [confidenceLevel, setConfidenceLevel] = useState('7');
  const [notes, setNotes] = useState(searchParams.get('notes') || '');
  const [attachments, setAttachments] = useState<TradeAttachment[]>([]);
  const [watchlistItemId] = useState(searchParams.get('watchlistId') || undefined);

  useEffect(() => {
    if (!id) return;
    const loadTrade = async () => {
      setLoading(true);
      try {
        const res = await apiRequest<{ trade: Trade }>(`/api/trades/${id}`);
        const t = res.trade;
        setTradeDate(t.tradeDate);
        setEntryTime(t.entryTime || '');
        setExitTime(t.exitTime || '');
        setInstrument(t.instrument);
        setSymbol(t.symbol);
        setExchange(t.exchange);
        setSegment(t.segment);
        setStrategy(t.strategy);
        setSide(t.side);
        setEntryPrice(String(t.entryPrice));
        setExitPrice(t.exitPrice !== null ? String(t.exitPrice) : '');
        setQuantity(String(t.quantity));
        setLotSize(String(t.lotSize || 1));
        setTargetPrice(t.targetPrice ? String(t.targetPrice) : '');
        setStopLoss(t.stopLoss ? String(t.stopLoss) : '');
        setAutoCharges(false);
        setBrokerage(String(t.brokerage));
        setOtherCharges(String(t.otherCharges));
        setPartialExits(t.partialExits || []);
        setEntryReason(t.entryReason || '');
        setExitReason(t.exitReason || '');
        setMarketConditions(t.marketConditions || '');
        setTradeSetup(t.tradeSetup || '');
        setMistakes(t.mistakes || []);
        setLessonsLearned(t.lessonsLearned || '');
        setEmotionalState(t.emotionalState || '');
        setConfidenceLevel(t.confidenceLevel ? String(t.confidenceLevel) : '7');
        setNotes(t.notes || '');
        setAttachments(t.attachments || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load trade.');
      } finally {
        setLoading(false);
      }
    };
    void loadTrade();
  }, [id]);

  // Live deterministic P/L calculation preview
  const liveCalc = useMemo(() => {
    const ep = Number.parseFloat(entryPrice) || 0;
    const xp = exitPrice ? Number.parseFloat(exitPrice) : null;
    const qty = Number.parseFloat(quantity) || 0;
    const ls = Number.parseFloat(lotSize) || 1;
    const sl = stopLoss ? Number.parseFloat(stopLoss) : null;
    const tp = targetPrice ? Number.parseFloat(targetPrice) : null;

    if (ep <= 0 || qty <= 0) return null;

    return calculateTradePnL({
      side,
      entryPrice: ep,
      exitPrice: xp && xp > 0 ? xp : null,
      quantity: qty,
      lotSize: ls > 0 ? ls : 1,
      stopLoss: sl && sl > 0 ? sl : null,
      targetPrice: tp && tp > 0 ? tp : null,
      segment,
      brokerage: Number.parseFloat(brokerage) || 0,
      otherCharges: Number.parseFloat(otherCharges) || 0,
      partialExits,
      brokerageConfig,
      autoCalculateCharges: autoCharges,
    });
  }, [
    side,
    entryPrice,
    exitPrice,
    quantity,
    lotSize,
    stopLoss,
    targetPrice,
    segment,
    brokerage,
    otherCharges,
    partialExits,
    brokerageConfig,
    autoCharges,
  ]);

  const toggleMistake = (m: string) => {
    setMistakes((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
    );
  };

  const addPartialExit = () => {
    setPartialExits((prev) => [
      ...prev,
      { id: `${Date.now()}`, price: Number.parseFloat(exitPrice) || Number.parseFloat(entryPrice) || 0, quantity: 1, time: '', notes: '' },
    ]);
  };

  const updatePartialExit = (pid: string, patch: Partial<PartialExit>) => {
    setPartialExits((prev) => prev.map((p) => (p.id === pid ? { ...p, ...patch } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    // Client-side per-field validation so errors appear directly under each field
    const errs: Record<string, string> = {};
    const ep = Number.parseFloat(entryPrice);
    const xp = exitPrice ? Number.parseFloat(exitPrice) : null;
    const qty = Number.parseFloat(quantity);
    const ls = Number.parseFloat(lotSize);
    const tp = targetPrice ? Number.parseFloat(targetPrice) : null;
    const sl = stopLoss ? Number.parseFloat(stopLoss) : null;
    const brk = Number.parseFloat(brokerage);
    const oth = Number.parseFloat(otherCharges);
    const conf = confidenceLevel ? Number.parseInt(confidenceLevel, 10) : null;

    if (!tradeDate || !/^\d{4}-\d{2}-\d{2}$/.test(tradeDate)) {
      errs.tradeDate = 'Please select a valid trade date.';
    }
    if (!instrument.trim()) {
      errs.instrument = 'Instrument / stock name is required.';
    }
    if (!entryPrice || !Number.isFinite(ep) || ep <= 0) {
      errs.entryPrice = 'Entry price must be greater than 0.';
    }
    if (exitPrice && (!Number.isFinite(xp) || (xp ?? 0) <= 0)) {
      errs.exitPrice = 'Exit price must be greater than 0 (or leave blank for Open).';
    }
    if (!quantity || !Number.isFinite(qty) || qty <= 0) {
      errs.quantity = `${isDerivativeSegment(segment) ? 'Lots' : 'Quantity'} must be greater than 0.`;
    }
    if (isDerivativeSegment(segment) && (!lotSize || !Number.isFinite(ls) || ls < 1)) {
      errs.lotSize = 'Lot size must be at least 1.';
    }
    if (targetPrice && (!Number.isFinite(tp) || (tp ?? 0) <= 0)) {
      errs.targetPrice = 'Target price must be greater than 0.';
    }
    if (stopLoss && (!Number.isFinite(sl) || (sl ?? 0) <= 0)) {
      errs.stopLoss = 'Stop loss must be greater than 0.';
    }
    if (!autoCharges && brokerage && (!Number.isFinite(brk) || brk < 0)) {
      errs.brokerage = 'Brokerage cannot be negative.';
    }
    if (!autoCharges && otherCharges && (!Number.isFinite(oth) || oth < 0)) {
      errs.otherCharges = 'Other charges cannot be negative.';
    }
    if (conf !== null && (!Number.isFinite(conf) || conf < 1 || conf > 10)) {
      errs.confidenceLevel = 'Confidence must be between 1 and 10.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      const firstKey = Object.keys(errs)[0];
      const el = document.querySelector(`[data-field="${firstKey}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus?.();
      }
      return;
    }

    setFieldErrors({});
    setSaving(true);

    try {
      const payload = {
        tradeDate,
        entryTime,
        exitTime,
        instrument: instrument.trim(),
        symbol: symbol.trim() || instrument.trim().toUpperCase().replace(/\s+/g, ''),
        exchange,
        segment,
        strategy,
        side,
        entryPrice: ep,
        exitPrice: xp,
        quantity: qty,
        lotSize: isDerivativeSegment(segment) ? ls : 1,
        partialExits: partialExits.filter((p) => p.price > 0 && p.quantity > 0),
        targetPrice: tp,
        stopLoss: sl,
        brokerage: Number.isFinite(brk) && brk >= 0 ? brk : 0,
        otherCharges: Number.isFinite(oth) && oth >= 0 ? oth : 0,
        autoCalculateCharges: autoCharges,
        entryReason,
        exitReason,
        marketConditions,
        tradeSetup,
        mistakes,
        lessonsLearned,
        emotionalState,
        confidenceLevel: conf ?? undefined,
        notes,
        attachments,
        watchlistItemId,
      };

      if (isEdit && id) {
        await apiRequest(`/api/trades/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess('Trade updated successfully.');
      } else {
        await apiRequest('/api/trades', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess('Trade recorded in your journal.');
      }

      await refreshBalance();
      setTimeout(() => navigate('/journal'), 500);
    } catch (err) {
      if (err instanceof ApiError && err.details && err.details.length > 0) {
        const mapped: Record<string, string> = {};
        for (const d of err.details) {
          const key = d.path.split('.')[0] || d.path;
          if (key && !mapped[key]) mapped[key] = d.message;
        }
        setFieldErrors(mapped);
        const firstKey = Object.keys(mapped)[0];
        const el = document.querySelector(`[data-field="${firstKey}"]`) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus?.();
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save trade.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-zinc-400">Loading trade details...</div>;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white">
              {isEdit ? 'Edit Trade' : 'Add Trade'}
            </h1>
            <p className="hidden sm:block text-xs text-zinc-400">
              Record essential fields in 30 seconds — P/L, R:R, and charges calculate live
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {success}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 columns: Entry fields */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-5">
          {/* Mobile live Net P/L compact strip (hidden on lg+) */}
          {liveCalc && (
            <div className="lg:hidden rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-400">Live Net P/L</div>
                <div
                  className={cn(
                    'text-lg font-bold num',
                    liveCalc.netPnL > 0 ? 'text-emerald-400' : liveCalc.netPnL < 0 ? 'text-red-400' : 'text-zinc-200',
                  )}
                >
                  {formatCurrency(liveCalc.netPnL, currency, { signed: true })}
                </div>
              </div>
              <div className="text-right text-[11px] text-zinc-400 num">
                <div>R:R {liveCalc.riskRewardRatio !== null ? `1:${liveCalc.riskRewardRatio}` : '—'}</div>
                <div>{liveCalc.returnPct >= 0 ? '+' : ''}{liveCalc.returnPct}%</div>
              </div>
            </div>
          )}
          {/* Basic Info */}
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
              <CardDescription>Instrument, timing, segment, and strategy</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Trade Date *</Label>
                <Input
                  type="date"
                  data-field="tradeDate"
                  className={errClass('tradeDate')}
                  value={tradeDate}
                  onChange={(e) => {
                    setTradeDate(e.target.value);
                    clearFieldError('tradeDate');
                  }}
                />
                <FieldErr name="tradeDate" />
              </div>
              <div className="space-y-1.5">
                <Label>Entry Time</Label>
                <Input type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Exit Time</Label>
                <Input type="time" value={exitTime} onChange={(e) => setExitTime(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Instrument / Stock Name *</Label>
                <Input
                  data-field="instrument"
                  className={errClass('instrument')}
                  placeholder="e.g. NIFTY 24500 CE, RELIANCE, BANKNIFTY FUT"
                  value={instrument}
                  onChange={(e) => {
                    setInstrument(e.target.value);
                    clearFieldError('instrument');
                  }}
                />
                <FieldErr name="instrument" />
              </div>
              <div className="space-y-1.5">
                <Label>Symbol</Label>
                <Input
                  placeholder="Auto-filled if blank"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Exchange</Label>
                <SelectNative value={exchange} onChange={(e) => setExchange(e.target.value as Exchange)}>
                  {EXCHANGE_OPTIONS.map((ex) => (
                    <option key={ex} value={ex}>{ex}</option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1.5">
                <Label>Market Segment</Label>
                <SelectNative value={segment} onChange={(e) => setSegment(e.target.value as TradeSegment)}>
                  {SEGMENT_OPTIONS.map((seg) => (
                    <option key={seg} value={seg}>{seg}</option>
                  ))}
                </SelectNative>
              </div>
              <div className="space-y-1.5">
                <Label>Trading Strategy</Label>
                <SelectNative value={strategy} onChange={(e) => setStrategy(e.target.value)}>
                  {strategies.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </SelectNative>
              </div>
            </CardContent>
          </Card>

          {/* Execution & Prices */}
          <Card>
            <CardHeader>
              <CardTitle>Execution & Charges</CardTitle>
              <CardDescription>
                {isDerivativeSegment(segment)
                  ? 'Derivatives mode active: Quantity represents number of lots × Lot Size.'
                  : 'Leave Exit Price blank to save as an Open trade.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Side toggle */}
              <div className="grid grid-cols-2 gap-2 max-w-xs">
                <button
                  type="button"
                  onClick={() => setSide('BUY')}
                  className={cn(
                    'h-9 rounded-lg text-xs font-semibold border transition-all',
                    side === 'BUY'
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                      : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-zinc-200',
                  )}
                >
                  BUY / LONG
                </button>
                <button
                  type="button"
                  onClick={() => setSide('SELL')}
                  className={cn(
                    'h-9 rounded-lg text-xs font-semibold border transition-all',
                    side === 'SELL'
                      ? 'bg-red-500 text-white border-red-400'
                      : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-zinc-200',
                  )}
                >
                  SELL / SHORT
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Entry Price *</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    data-field="entryPrice"
                    className={errClass('entryPrice')}
                    placeholder="0.00"
                    value={entryPrice}
                    onChange={(e) => {
                      setEntryPrice(e.target.value);
                      clearFieldError('entryPrice');
                    }}
                  />
                  <FieldErr name="entryPrice" />
                </div>
                <div className="space-y-1.5">
                  <Label>Exit Price</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    data-field="exitPrice"
                    className={errClass('exitPrice')}
                    placeholder="Open if empty"
                    value={exitPrice}
                    onChange={(e) => {
                      setExitPrice(e.target.value);
                      clearFieldError('exitPrice');
                    }}
                  />
                  <FieldErr name="exitPrice" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isDerivativeSegment(segment) ? 'Lots *' : 'Quantity *'}</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    data-field="quantity"
                    className={errClass('quantity')}
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value);
                      clearFieldError('quantity');
                    }}
                  />
                  <FieldErr name="quantity" />
                </div>
                {isDerivativeSegment(segment) && (
                  <div className="space-y-1.5">
                    <Label>Lot Size (Units / Lot) *</Label>
                    <Input
                      type="number"
                      step="1"
                      min="1"
                      data-field="lotSize"
                      className={errClass('lotSize')}
                      placeholder="e.g. 75 for NIFTY"
                      value={lotSize}
                      onChange={(e) => {
                        setLotSize(e.target.value);
                        clearFieldError('lotSize');
                      }}
                    />
                    <FieldErr name="lotSize" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>Target Price</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    data-field="targetPrice"
                    className={errClass('targetPrice')}
                    placeholder="Optional"
                    value={targetPrice}
                    onChange={(e) => {
                      setTargetPrice(e.target.value);
                      clearFieldError('targetPrice');
                    }}
                  />
                  <FieldErr name="targetPrice" />
                </div>
                <div className="space-y-1.5">
                  <Label>Stop Loss</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    data-field="stopLoss"
                    className={errClass('stopLoss')}
                    placeholder="Recommended"
                    value={stopLoss}
                    onChange={(e) => {
                      setStopLoss(e.target.value);
                      clearFieldError('stopLoss');
                    }}
                  />
                  <FieldErr name="stopLoss" />
                </div>
              </div>

              {/* Charges */}
              <div className="pt-3 border-t border-white/[0.06] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch checked={autoCharges} onCheckedChange={setAutoCharges} />
                    <span className="text-xs text-zinc-300">
                      Auto-calculate brokerage & statutory charges from Settings schedule
                    </span>
                  </div>
                </div>
                {!autoCharges && (
                  <div className="grid grid-cols-2 gap-4 max-w-md">
                    <div className="space-y-1.5">
                      <Label>Brokerage</Label>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        data-field="brokerage"
                        className={errClass('brokerage')}
                        value={brokerage}
                        onChange={(e) => {
                          setBrokerage(e.target.value);
                          clearFieldError('brokerage');
                        }}
                      />
                      <FieldErr name="brokerage" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Other Charges (STT, GST, etc.)</Label>
                      <Input
                        type="number"
                        step="any"
                        min="0"
                        data-field="otherCharges"
                        className={errClass('otherCharges')}
                        value={otherCharges}
                        onChange={(e) => {
                          setOtherCharges(e.target.value);
                          clearFieldError('otherCharges');
                        }}
                      />
                      <FieldErr name="otherCharges" />
                    </div>
                  </div>
                )}
              </div>

              {/* Partial Exits */}
              <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Partial Exits (Optional)</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addPartialExit}>
                    <Plus className="h-3.5 w-3.5" /> Add Partial Exit
                  </Button>
                </div>
                {partialExits.map((p) => (
                  <div key={p.id} className="grid grid-cols-12 gap-2 items-center">
                    <Input
                      type="number"
                      step="any"
                      placeholder="Exit price"
                      className="col-span-4 h-8 text-xs"
                      value={p.price || ''}
                      onChange={(e) => updatePartialExit(p.id, { price: Number.parseFloat(e.target.value) || 0 })}
                    />
                    <Input
                      type="number"
                      step="any"
                      placeholder={isDerivativeSegment(segment) ? 'Lots' : 'Qty'}
                      className="col-span-3 h-8 text-xs"
                      value={p.quantity || ''}
                      onChange={(e) => updatePartialExit(p.id, { quantity: Number.parseFloat(e.target.value) || 0 })}
                    />
                    <Input
                      type="time"
                      className="col-span-3 h-8 text-xs"
                      value={p.time || ''}
                      onChange={(e) => updatePartialExit(p.id, { time: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="col-span-2 h-8 text-red-400"
                      onClick={() => setPartialExits((prev) => prev.filter((x) => x.id !== p.id))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Psychology, Context & Mistakes */}
          <Card>
            <CardHeader>
              <CardTitle>Journal Context & Psychology</CardTitle>
              <CardDescription>Capture why you took the trade and what you learned</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Market Conditions</Label>
                  <SelectNative
                    value={marketConditions}
                    onChange={(e) => setMarketConditions(e.target.value)}
                  >
                    <option value="">Select condition</option>
                    {MARKET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1.5">
                  <Label>Emotional State</Label>
                  <SelectNative
                    value={emotionalState}
                    onChange={(e) => setEmotionalState(e.target.value)}
                  >
                    {EMOTIONAL_STATES.map((em) => (
                      <option key={em} value={em}>{em}</option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1.5">
                  <Label>Confidence Level (1–10)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="10"
                    data-field="confidenceLevel"
                    className={errClass('confidenceLevel')}
                    value={confidenceLevel}
                    onChange={(e) => {
                      setConfidenceLevel(e.target.value);
                      clearFieldError('confidenceLevel');
                    }}
                  />
                  <FieldErr name="confidenceLevel" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Entry Reason</Label>
                  <Textarea
                    placeholder="Why did you enter?"
                    value={entryReason}
                    onChange={(e) => setEntryReason(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Exit Reason</Label>
                  <Textarea
                    placeholder="Why did you exit?"
                    value={exitReason}
                    onChange={(e) => setExitReason(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Mistakes Made (click to tag)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {MISTAKE_TYPES.map((m) => {
                    const active = mistakes.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMistake(m)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] border transition-colors',
                          active
                            ? 'bg-red-500/20 text-red-300 border-red-500/40'
                            : 'bg-white/[0.03] text-zinc-400 border-white/10 hover:text-zinc-200',
                        )}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Trade Setup</Label>
                  <Input
                    placeholder="e.g. 15m flag breakout above PDH"
                    value={tradeSetup}
                    onChange={(e) => setTradeSetup(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Lessons Learned</Label>
                  <Input
                    placeholder="Key takeaway for next session"
                    value={lessonsLearned}
                    onChange={(e) => setLessonsLearned(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Personal Notes</Label>
                <Textarea
                  placeholder="Any additional observations..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="pt-2 border-t border-white/[0.06]">
                <Label className="block mb-2">Screenshots & Attachments</Label>
                <ScreenshotUploader
                  attachments={attachments}
                  onChange={setAttachments}
                  tradeFolder={id || 'new'}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right sticky column: Live P/L Calculator */}
        <div className="space-y-4">
          <div className="lg:sticky lg:top-20 space-y-4">
            <Card className="border-emerald-500/25 bg-gradient-to-b from-emerald-500/[0.06] to-[#0f1116]">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-emerald-400" /> Live P/L Preview
                  </CardTitle>
                  {liveCalc && (
                    <Badge
                      variant={
                        liveCalc.outcome === 'Profit'
                          ? 'default'
                          : liveCalc.outcome === 'Loss'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {liveCalc.outcome}
                    </Badge>
                  )}
                </div>
                <CardDescription>Auto-calculated as you type</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!liveCalc ? (
                  <p className="text-xs text-zinc-500 py-4 text-center">
                    Enter entry price and quantity to preview exact P/L and risk metrics.
                  </p>
                ) : (
                  <>
                    <div className="rounded-xl bg-black/40 border border-white/[0.07] p-4 text-center">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                        Net P/L
                      </div>
                      <div
                        className={cn(
                          'text-3xl font-bold tracking-tight num mt-1',
                          liveCalc.netPnL > 0
                            ? 'text-emerald-400'
                            : liveCalc.netPnL < 0
                              ? 'text-red-400'
                              : 'text-zinc-200',
                        )}
                      >
                        {formatCurrency(liveCalc.netPnL, currency, { signed: true })}
                      </div>
                      <div className="text-xs text-zinc-400 mt-1 num">
                        Return: {liveCalc.returnPct >= 0 ? '+' : ''}
                        {liveCalc.returnPct}%
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Effective Qty</span>
                        <span className="text-zinc-100 font-medium num">
                          {liveCalc.effectiveQuantity.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Capital Used</span>
                        <span className="text-zinc-100 font-medium num">
                          {formatCurrency(liveCalc.capitalUsed, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Gross P/L</span>
                        <span
                          className={cn(
                            'font-medium num',
                            liveCalc.grossPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                          )}
                        >
                          {formatCurrency(liveCalc.grossPnL, currency, { signed: true })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Brokerage</span>
                        <span className="text-zinc-200 num">
                          {formatCurrency(liveCalc.brokerage, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Other Charges</span>
                        <span className="text-zinc-200 num">
                          {formatCurrency(liveCalc.otherCharges, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-white/[0.06]">
                        <span className="text-zinc-400">Planned Risk</span>
                        <span className="text-amber-300 font-medium num">
                          {liveCalc.plannedRiskAmount !== null
                            ? formatCurrency(liveCalc.plannedRiskAmount, currency)
                            : 'No Stop Loss!'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Risk / Reward</span>
                        <span className="text-emerald-300 font-semibold num">
                          {liveCalc.riskRewardRatio !== null
                            ? `1 : ${liveCalc.riskRewardRatio}`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    {autoCharges && (
                      <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5 text-[10px] text-zinc-400 space-y-1">
                        <div className="font-medium text-zinc-300">Auto-charge breakdown</div>
                        <div className="flex justify-between">
                          <span>STT</span>
                          <span className="num">{formatCurrency(liveCalc.chargeBreakdown.stt, currency)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Exchange + SEBI</span>
                          <span className="num">
                            {formatCurrency(
                              liveCalc.chargeBreakdown.exchangeCharges + liveCalc.chargeBreakdown.sebiCharges,
                              currency,
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>GST + Stamp Duty</span>
                          <span className="num">
                            {formatCurrency(
                              liveCalc.chargeBreakdown.gst + liveCalc.chargeBreakdown.stampDuty,
                              currency,
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <Button type="submit" className="w-full h-10 mt-2" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" /> {isEdit ? 'Update Trade' : 'Save Trade'}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    </div>
  );
};
