import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Brain, Save, Trash2, CheckCircle2 } from 'lucide-react';
import {
  EMOTIONAL_STATES,
  type PsychologyLog,
  type PsychologyReport,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency, todayISO } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SelectNative } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface PsychologyResponse {
  logs: PsychologyLog[];
  report: PsychologyReport;
}

export const TradingPsychologyPage: React.FC = () => {
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [logs, setLogs] = useState<PsychologyLog[]>([]);
  const [report, setReport] = useState<PsychologyReport | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [date, setDate] = useState(todayISO());
  const [preFeeling, setPreFeeling] = useState('Calm & Focused');
  const [confidenceLevel, setConfidenceLevel] = useState(7);
  const [emotionallyReady, setEmotionallyReady] = useState(true);
  const [tradingObjective, setTradingObjective] = useState('');
  const [followedStrategy, setFollowedStrategy] = useState<boolean>(true);
  const [tradedEmotionally, setTradedEmotionally] = useState<boolean>(false);
  const [followedRiskManagement, setFollowedRiskManagement] = useState<boolean>(true);
  const [satisfiedWithDecisions, setSatisfiedWithDecisions] = useState<boolean>(true);
  const [impulsiveTradeCount, setImpulsiveTradeCount] = useState(0);
  const [revengeTradeCount, setRevengeTradeCount] = useState(0);
  const [fearLevel, setFearLevel] = useState(3);
  const [greedLevel, setGreedLevel] = useState(3);
  const [notes, setNotes] = useState('');

  const load = async () => {
    const res = await apiRequest<PsychologyResponse>('/api/psychology');
    setLogs(res.logs);
    setReport(res.report);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await apiRequest('/api/psychology', {
      method: 'POST',
      body: JSON.stringify({
        date,
        preFeeling,
        confidenceLevel,
        emotionallyReady,
        tradingObjective,
        followedStrategy,
        tradedEmotionally,
        followedRiskManagement,
        satisfiedWithDecisions,
        impulsiveTradeCount,
        revengeTradeCount,
        fearLevel,
        greedLevel,
        notes,
      }),
    });
    setSavedMsg(`Psychology log saved for ${date}.`);
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/psychology/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Trading Psychology</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Track emotional readiness, fear/greed balance, and discipline against actual P/L
        </p>
      </div>

      {report && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <StatCard
            label="Avg Confidence"
            value={`${report.avgConfidence || 0} / 10`}
            icon={Brain}
            sublabel={`${report.totalLogs} log(s)`}
          />
          <StatCard
            label="Strategy Discipline"
            value={`${report.strategyFollowRate}%`}
            tone={report.strategyFollowRate >= 70 ? 'profit' : 'warning'}
          />
          <StatCard
            label="Risk Mgmt Adhered"
            value={`${report.riskFollowRate}%`}
            tone={report.riskFollowRate >= 70 ? 'profit' : 'loss'}
          />
          <StatCard
            label="Impulsive / Revenge"
            value={`${report.totalImpulsiveTrades} / ${report.totalRevengeTrades}`}
            tone={report.totalImpulsiveTrades + report.totalRevengeTrades > 0 ? 'loss' : 'profit'}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-3 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Daily Check-In & Review</CardTitle>
              <CardDescription>Complete before and after each trading session</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {savedMsg && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" /> {savedMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>How am I feeling?</Label>
                  <SelectNative value={preFeeling} onChange={(e) => setPreFeeling(e.target.value)}>
                    {EMOTIONAL_STATES.map((em) => (
                      <option key={em} value={em}>{em}</option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1.5">
                  <Label>Confidence (1–10): {confidenceLevel}</Label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={confidenceLevel}
                    onChange={(e) => setConfidenceLevel(Number(e.target.value))}
                    className="w-full accent-emerald-500 mt-2"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Today's Trading Objective</Label>
                <Input
                  placeholder="e.g. Execute patiently with max 2% daily risk"
                  value={tradingObjective}
                  onChange={(e) => setTradingObjective(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                <label className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-200">
                  <span>Emotionally ready to trade?</span>
                  <Switch checked={emotionallyReady} onCheckedChange={setEmotionallyReady} />
                </label>
                <label className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-200">
                  <span>Followed my strategy?</span>
                  <Switch checked={followedStrategy} onCheckedChange={setFollowedStrategy} />
                </label>
                <label className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-200">
                  <span>Followed risk management?</span>
                  <Switch checked={followedRiskManagement} onCheckedChange={setFollowedRiskManagement} />
                </label>
                <label className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-200">
                  <span>Traded emotionally?</span>
                  <Switch checked={tradedEmotionally} onCheckedChange={setTradedEmotionally} />
                </label>
                <label className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-200 sm:col-span-2">
                  <span>Satisfied with my decisions?</span>
                  <Switch checked={satisfiedWithDecisions} onCheckedChange={setSatisfiedWithDecisions} />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1.5">
                  <Label>Fear (1–10)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={fearLevel}
                    onChange={(e) => setFearLevel(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Greed (1–10)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={greedLevel}
                    onChange={(e) => setGreedLevel(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Impulsive Trades</Label>
                  <Input
                    type="number"
                    min={0}
                    value={impulsiveTradeCount}
                    onChange={(e) => setImpulsiveTradeCount(Number(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Revenge Trades</Label>
                  <Input
                    type="number"
                    min={0}
                    value={revengeTradeCount}
                    onChange={(e) => setRevengeTradeCount(Number(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Mindset Reflection</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Triggers, urges, patience notes..."
                />
              </div>

              <Button type="submit" size="sm">
                <Save className="h-3.5 w-3.5" /> Save Psychology Entry
              </Button>
            </CardContent>
          </Card>
        </form>

        {/* Right side: Emotion vs P/L Report + History */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Emotional State vs Net P/L</CardTitle>
              <CardDescription>How your mindset correlates with results</CardDescription>
            </CardHeader>
            <CardContent className="h-[240px]">
              {!report || report.performanceByEmotion.length === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">
                  Tag emotional state on your trades to see performance by mood.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.performanceByEmotion} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" stroke="#71717a" fontSize={10} />
                    <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={10} width={100} />
                    <ReferenceLine x={0} stroke="rgba(255,255,255,0.2)" />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#101319', border: '1px solid rgba(255,255,255,0.1)', fontSize: '12px' }}
                      formatter={(val: number) => [formatCurrency(val, currency, { signed: true }), 'Net P/L']}
                    />
                    <Bar dataKey="netPnL" radius={[0, 4, 4, 0]}>
                      {report.performanceByEmotion.map((e, i) => (
                        <Cell key={i} fill={e.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Psychology Logs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[340px] overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-xs text-zinc-500">No check-ins logged yet.</p>
              ) : (
                logs.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-100">{l.date}</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(l.id)}
                        className="text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="text-zinc-400">
                      Mood: <span className="text-zinc-200">{l.preFeeling}</span> · Conf:{' '}
                      <span className="text-emerald-400">{l.confidenceLevel}/10</span> · Fear:{' '}
                      <span className={cn(l.fearLevel >= 7 ? 'text-red-400' : 'text-zinc-300')}>{l.fearLevel}</span> · Greed:{' '}
                      <span className={cn(l.greedLevel >= 7 ? 'text-amber-300' : 'text-zinc-300')}>{l.greedLevel}</span>
                    </div>
                    {l.notes && <p className="text-zinc-500 truncate">{l.notes}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
