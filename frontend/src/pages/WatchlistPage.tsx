import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Plus, Trash2, ArrowRightCircle } from 'lucide-react';
import {
  EXCHANGE_OPTIONS,
  SEGMENT_OPTIONS,
  WATCHLIST_STATUS_OPTIONS,
  type Exchange,
  type TradeSegment,
  type TradeSide,
  type WatchlistItem,
  type WatchlistStatus,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/EmptyState';

export const WatchlistPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [instrument, setInstrument] = useState('');
  const [exchange, setExchange] = useState<Exchange>('NSE');
  const [segment, setSegment] = useState<TradeSegment>('Intraday');
  const [side, setSide] = useState<TradeSide>('BUY');
  const [plannedEntry, setPlannedEntry] = useState('');
  const [target, setTarget] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [tradingSetup, setTradingSetup] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<WatchlistStatus>('Watching');

  const load = async () => {
    const res = await apiRequest<{ items: WatchlistItem[] }>('/api/watchlist');
    setItems(res.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify({
        instrument,
        exchange,
        segment,
        side,
        plannedEntry: plannedEntry || null,
        target: target || null,
        stopLoss: stopLoss || null,
        tradingSetup,
        notes,
        status,
      }),
    });
    setInstrument('');
    setPlannedEntry('');
    setTarget('');
    setStopLoss('');
    setTradingSetup('');
    setNotes('');
    await load();
  };

  const handleStatusChange = async (item: WatchlistItem, nextStatus: WatchlistStatus) => {
    await apiRequest(`/api/watchlist/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        instrument: item.instrument,
        symbol: item.symbol,
        exchange: item.exchange,
        segment: item.segment,
        side: item.side,
        plannedEntry: item.plannedEntry,
        target: item.target,
        stopLoss: item.stopLoss,
        tradingSetup: item.tradingSetup,
        notes: item.notes,
        status: nextStatus,
      }),
    });
    await load();
  };

  const convertToTrade = (item: WatchlistItem) => {
    const qs = new URLSearchParams({
      watchlistId: item.id,
      instrument: item.instrument,
      symbol: item.symbol,
      exchange: item.exchange,
      segment: item.segment,
      side: item.side,
      ...(item.plannedEntry ? { entry: String(item.plannedEntry) } : {}),
      ...(item.target ? { target: String(item.target) } : {}),
      ...(item.stopLoss ? { sl: String(item.stopLoss) } : {}),
      ...(item.tradingSetup ? { setup: item.tradingSetup } : {}),
      ...(item.notes ? { notes: item.notes } : {}),
    });
    navigate(`/add-trade?${qs.toString()}`);
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/watchlist/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Watchlist & Trade Planner</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Plan setups before the bell and convert any ready setup into a live trade in one click
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Planned Setup</CardTitle>
          <CardDescription>No live market data required — plan your exact levels manually</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="space-y-1">
              <Label>Instrument *</Label>
              <Input
                placeholder="e.g. TATAMOTORS"
                value={instrument}
                onChange={(e) => setInstrument(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Exchange</Label>
              <SelectNative value={exchange} onChange={(e) => setExchange(e.target.value as Exchange)}>
                {EXCHANGE_OPTIONS.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label>Segment</Label>
              <SelectNative value={segment} onChange={(e) => setSegment(e.target.value as TradeSegment)}>
                {SEGMENT_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label>Bias & Status</Label>
              <div className="grid grid-cols-2 gap-2">
                <SelectNative value={side} onChange={(e) => setSide(e.target.value as TradeSide)}>
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </SelectNative>
                <SelectNative value={status} onChange={(e) => setStatus(e.target.value as WatchlistStatus)}>
                  {WATCHLIST_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </SelectNative>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Planned Entry</Label>
              <Input type="number" step="any" value={plannedEntry} onChange={(e) => setPlannedEntry(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Target</Label>
              <Input type="number" step="any" value={target} onChange={(e) => setTarget(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Stop Loss</Label>
              <Input type="number" step="any" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Setup</Label>
              <Input placeholder="Breakout, Flag, etc." value={tradingSetup} onChange={(e) => setTradingSetup(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 space-y-1">
              <Label>Notes</Label>
              <Input placeholder="Trigger condition or key level note" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" size="sm">
                <Plus className="h-3.5 w-3.5" /> Add to Watchlist
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          icon={Eye}
          title="Your watchlist is empty"
          description="Add instruments you want to track with planned entry, target, and stop loss levels."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => (
            <Card key={item.id} className="surface-card-hover flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {item.instrument}
                      <Badge variant={item.side === 'BUY' ? 'default' : 'destructive'}>
                        {item.side}
                      </Badge>
                    </CardTitle>
                    <CardDescription>
                      {item.exchange} · {item.segment} {item.tradingSetup && `· ${item.tradingSetup}`}
                    </CardDescription>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-4 gap-2 rounded-lg bg-black/30 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-zinc-500">Entry</div>
                    <div className="font-semibold text-zinc-100 num">
                      {item.plannedEntry ? formatCurrency(item.plannedEntry, currency) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500">Target</div>
                    <div className="font-semibold text-emerald-400 num">
                      {item.target ? formatCurrency(item.target, currency) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500">SL</div>
                    <div className="font-semibold text-red-400 num">
                      {item.stopLoss ? formatCurrency(item.stopLoss, currency) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500">R:R</div>
                    <div className="font-semibold text-emerald-300 num">
                      {item.riskReward ? `1:${item.riskReward}` : '—'}
                    </div>
                  </div>
                </div>

                {item.notes && <p className="text-zinc-400">{item.notes}</p>}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <SelectNative
                    value={item.status}
                    onChange={(e) => handleStatusChange(item, e.target.value as WatchlistStatus)}
                    className="h-8 text-[11px] w-[140px]"
                  >
                    {WATCHLIST_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </SelectNative>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => convertToTrade(item)}
                    disabled={item.status === 'Trade Taken'}
                  >
                    <ArrowRightCircle className="h-3.5 w-3.5" /> Convert
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
