import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Save,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import { addDays, format, parseISO } from 'date-fns';
import type {
  DailyJournal,
  DailyJournalWatchItem,
  DashboardMetrics,
  Trade,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency, todayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';

interface JournalResponse {
  journal: DailyJournal;
  trades: Trade[];
  metrics: DashboardMetrics;
}

export const DailyJournalPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const date = searchParams.get('date') || todayISO();
  const [journal, setJournal] = useState<DailyJournal | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<JournalResponse>(`/api/journal/${date}`);
      setJournal(res.journal);
      setTrades(res.trades);
      setMetrics(res.metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily journal.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  const shiftDate = (delta: number) => {
    const next = format(addDays(parseISO(date), delta), 'yyyy-MM-dd');
    setSearchParams({ date: next });
  };

  const updateField = <K extends keyof DailyJournal>(key: K, value: DailyJournal[K]) => {
    setJournal((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const addWatchRow = () => {
    if (!journal) return;
    const item: DailyJournalWatchItem = {
      id: `${Date.now()}`,
      instrument: '',
      plannedEntry: null,
      target: null,
      stopLoss: null,
      reason: '',
    };
    updateField('watchlistItems', [...journal.watchlistItems, item]);
  };

  const updateWatchRow = (id: string, patch: Partial<DailyJournalWatchItem>) => {
    if (!journal) return;
    updateField(
      'watchlistItems',
      journal.watchlistItems.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    );
  };

  const handleSave = async () => {
    if (!journal) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ journal: DailyJournal }>(`/api/journal/${date}`, {
        method: 'PUT',
        body: JSON.stringify({
          date: journal.date,
          startingBalance: Number(journal.startingBalance) || 0,
          marketOpeningNotes: journal.marketOpeningNotes,
          tradingGoal: journal.tradingGoal,
          dailyRiskLimit: Number(journal.dailyRiskLimit) || 0,
          watchlistItems: journal.watchlistItems.filter((w) => w.instrument.trim().length > 0),
          marketMovement: journal.marketMovement,
          mistakesSummary: journal.mistakesSummary,
          riskRewardNotes: journal.riskRewardNotes,
          whatWentRight: journal.whatWentRight,
          whatWentWrong: journal.whatWentWrong,
          whatDidILearn: journal.whatDidILearn,
        }),
      });
      setJournal(res.journal);
      setSavedMsg('Daily journal saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save journal.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !journal) {
    return <div className="p-8 text-center text-xs text-zinc-400">Loading daily notebook...</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header & Date Navigator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Daily Trading Journal</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            {journal.dayOfWeek}, {date} — Digital notebook saved independently of trades
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0d1016] p-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftDate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setSearchParams({ date: e.target.value })}
              className="h-7 w-[135px] text-xs border-0 bg-transparent"
            />
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftDate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate(`/add-trade?date=${date}`)}>
            <PlusCircle className="h-3.5 w-3.5" /> Add Trade
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Journal
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {savedMsg}
        </div>
      )}

      {/* Pre-market section */}
      <Card>
        <CardHeader>
          <CardTitle>Opening Session Plan</CardTitle>
          <CardDescription>Start the day with clarity, limits, and market context</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Starting Balance</Label>
              <Input
                type="number"
                step="any"
                value={journal.startingBalance}
                onChange={(e) => updateField('startingBalance', Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Daily Risk Limit</Label>
              <Input
                type="number"
                step="any"
                value={journal.dailyRiskLimit}
                onChange={(e) => updateField('dailyRiskLimit', Number(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Today's Trading Goal</Label>
              <Input
                placeholder="e.g. Follow only A+ setups"
                value={journal.tradingGoal}
                onChange={(e) => updateField('tradingGoal', e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Market Opening Notes</Label>
            <Textarea
              placeholder="Gap up/down, key support/resistance, global cues, important news..."
              value={journal.marketOpeningNotes}
              onChange={(e) => updateField('marketOpeningNotes', e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Notebook Trade Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Day's Trade Ledger</CardTitle>
            <CardDescription>{trades.length} trade(s) executed on {date}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate(`/add-trade?date=${date}`)}>
            <Plus className="h-3.5 w-3.5" /> Log Trade
          </Button>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-y border-white/[0.07] bg-white/[0.02] text-left text-[11px] uppercase tracking-wider text-zinc-400">
                <th className="py-2.5 px-4">Name</th>
                <th className="py-2.5 px-3 text-right">Buy</th>
                <th className="py-2.5 px-3 text-right">Sell</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Target</th>
                <th className="py-2.5 px-3 text-right">SL</th>
                <th className="py-2.5 px-4 text-right">P/L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {trades.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-500">
                    No trades logged on {date} yet.
                  </td>
                </tr>
              ) : (
                trades.map((t) => {
                  const buyPrice = t.side === 'BUY' ? t.entryPrice : t.exitPrice;
                  const sellPrice = t.side === 'SELL' ? t.entryPrice : t.exitPrice;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => navigate(`/edit-trade/${t.id}`)}
                      className="hover:bg-white/[0.03] cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-medium text-zinc-100">
                        {t.instrument}
                        <Badge variant={t.side === 'BUY' ? 'default' : 'destructive'} className="ml-2 text-[9px]">
                          {t.side}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right num text-zinc-300">
                        {buyPrice !== null ? formatCurrency(buyPrice, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-zinc-300">
                        {sellPrice !== null ? formatCurrency(sellPrice, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-zinc-300">
                        {t.quantity * (t.lotSize || 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-zinc-400">
                        {t.targetPrice ? formatCurrency(t.targetPrice, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right num text-zinc-400">
                        {t.stopLoss ? formatCurrency(t.stopLoss, currency) : '—'}
                      </td>
                      <td
                        className={cn(
                          'py-2.5 px-4 text-right font-semibold num',
                          t.netPnL > 0 ? 'text-emerald-400' : t.netPnL < 0 ? 'text-red-400' : 'text-zinc-300',
                        )}
                      >
                        {formatCurrency(t.netPnL, currency, { signed: true })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Notebook Watchlist */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Watchlist for the Day</CardTitle>
            <CardDescription>Planned setups and triggers</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={addWatchRow}>
            <Plus className="h-3.5 w-3.5" /> Add Row
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {journal.watchlistItems.length === 0 && (
            <p className="text-xs text-zinc-500">No watchlist items added for this day.</p>
          )}
          {journal.watchlistItems.map((w) => (
            <div key={w.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <Input
                placeholder="Instrument"
                className="md:col-span-3 h-8 text-xs"
                value={w.instrument}
                onChange={(e) => updateWatchRow(w.id, { instrument: e.target.value })}
              />
              <Input
                type="number"
                step="any"
                placeholder="Planned Entry"
                className="md:col-span-2 h-8 text-xs"
                value={w.plannedEntry ?? ''}
                onChange={(e) =>
                  updateWatchRow(w.id, { plannedEntry: e.target.value ? Number(e.target.value) : null })
                }
              />
              <Input
                type="number"
                step="any"
                placeholder="Target"
                className="md:col-span-1 h-8 text-xs"
                value={w.target ?? ''}
                onChange={(e) =>
                  updateWatchRow(w.id, { target: e.target.value ? Number(e.target.value) : null })
                }
              />
              <Input
                type="number"
                step="any"
                placeholder="SL"
                className="md:col-span-1 h-8 text-xs"
                value={w.stopLoss ?? ''}
                onChange={(e) =>
                  updateWatchRow(w.id, { stopLoss: e.target.value ? Number(e.target.value) : null })
                }
              />
              <Input
                placeholder="Reason for watching"
                className="md:col-span-4 h-8 text-xs"
                value={w.reason}
                onChange={(e) => updateWatchRow(w.id, { reason: e.target.value })}
              />
              <Button
                variant="ghost"
                size="icon"
                className="md:col-span-1 h-8 text-red-400"
                onClick={() =>
                  updateField(
                    'watchlistItems',
                    journal.watchlistItems.filter((x) => x.id !== w.id),
                  )
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* After Trade Close Summary */}
      <Card>
        <CardHeader>
          <CardTitle>After Trade Close Summary</CardTitle>
          <CardDescription>Auto-calculated from recorded trades</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Total Profit</div>
            <div className="text-emerald-400 font-semibold num mt-1">
              {formatCurrency(metrics?.totalProfit ?? 0, currency)}
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Total Loss</div>
            <div className="text-red-400 font-semibold num mt-1">
              {formatCurrency(metrics?.totalLoss ? -metrics.totalLoss : 0, currency)}
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Net P/L</div>
            <div className={cn('font-semibold num mt-1', (metrics?.netPnL ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {formatCurrency(metrics?.netPnL ?? 0, currency, { signed: true })}
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Brokerage & Fees</div>
            <div className="text-amber-300 font-semibold num mt-1">
              {formatCurrency(metrics?.totalCharges ?? 0, currency)}
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Closing Balance</div>
            <div className="text-white font-semibold num mt-1">
              {formatCurrency(metrics?.currentBalance ?? journal.startingBalance, currency)}
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3">
            <div className="text-zinc-500">Trades</div>
            <div className="text-white font-semibold num mt-1">{trades.length}</div>
          </div>
        </CardContent>
      </Card>

      {/* Observations */}
      <Card>
        <CardHeader>
          <CardTitle>My Observation</CardTitle>
          <CardDescription>End-of-day self review to compound discipline</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Market Movement</Label>
            <Textarea
              value={journal.marketMovement}
              onChange={(e) => updateField('marketMovement', e.target.value)}
              placeholder="How did the market behave today?"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Mistakes</Label>
            <Textarea
              value={journal.mistakesSummary}
              onChange={(e) => updateField('mistakesSummary', e.target.value)}
              placeholder="Any rules broken or impulsive actions?"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Risk / Reward Notes</Label>
            <Textarea
              value={journal.riskRewardNotes}
              onChange={(e) => updateField('riskRewardNotes', e.target.value)}
              placeholder="Did you honor stop losses and targets?"
            />
          </div>
          <div className="space-y-1.5">
            <Label>What Went Right?</Label>
            <Textarea
              value={journal.whatWentRight}
              onChange={(e) => updateField('whatWentRight', e.target.value)}
              placeholder="Habits and executions to repeat..."
            />
          </div>
          <div className="space-y-1.5">
            <Label>What Went Wrong?</Label>
            <Textarea
              value={journal.whatWentWrong}
              onChange={(e) => updateField('whatWentWrong', e.target.value)}
              placeholder="Areas needing correction..."
            />
          </div>
          <div className="space-y-1.5">
            <Label>What Did I Learn?</Label>
            <Textarea
              value={journal.whatDidILearn}
              onChange={(e) => updateField('whatDidILearn', e.target.value)}
              placeholder="Key lesson to carry into tomorrow..."
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
