import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { AlertTriangle, Plus, Trash2, TrendingDown, Award } from 'lucide-react';
import {
  MISTAKE_TYPES,
  type MistakeAnalyticsSummary,
  type MistakeLog,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, todayISO } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SelectNative } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

interface MistakesResponse {
  logs: MistakeLog[];
  analytics: MistakeAnalyticsSummary;
}

export const MistakeTrackerPage: React.FC = () => {
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [logs, setLogs] = useState<MistakeLog[]>([]);
  const [analytics, setAnalytics] = useState<MistakeAnalyticsSummary | null>(null);

  const [date, setDate] = useState(todayISO());
  const [mistakeType, setMistakeType] = useState<string>(MISTAKE_TYPES[0]);
  const [instrument, setInstrument] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [financialImpact, setFinancialImpact] = useState('0');
  const [description, setDescription] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');

  const load = async () => {
    const res = await apiRequest<MistakesResponse>('/api/mistakes');
    setLogs(res.logs);
    setAnalytics(res.analytics);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/mistakes', {
      method: 'POST',
      body: JSON.stringify({
        date,
        mistakeType,
        instrument,
        severity,
        financialImpact: Number.parseFloat(financialImpact) || 0,
        description,
        correctiveAction,
      }),
    });
    setInstrument('');
    setFinancialImpact('0');
    setDescription('');
    setCorrectiveAction('');
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/mistakes/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Mistake Tracker</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Measure the exact cost of repeated errors and track your improvement score
        </p>
      </div>

      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          <StatCard
            label="Total Mistakes"
            value={String(analytics.totalMistakes)}
            sublabel={
              analytics.monthOverMonthDelta !== null
                ? `${analytics.monthOverMonthDelta <= 0 ? '' : '+'}${analytics.monthOverMonthDelta} vs prev month`
                : 'Standalone + trade tags'
            }
            icon={AlertTriangle}
            tone={analytics.totalMistakes > 0 ? 'warning' : 'profit'}
          />
          <StatCard
            label="Financial Impact"
            value={formatCurrency(
              analytics.totalFinancialImpact > 0 ? -analytics.totalFinancialImpact : 0,
              currency,
            )}
            icon={TrendingDown}
            tone={analytics.totalFinancialImpact > 0 ? 'loss' : 'default'}
          />
          <StatCard
            label="Most Repeated"
            value={analytics.mostRepeated ? `${analytics.mostRepeated.count}×` : 'None'}
            sublabel={analytics.mostRepeated?.type ?? 'Clean record'}
            tone={analytics.mostRepeated ? 'warning' : 'profit'}
          />
          <StatCard
            label="Improvement Score"
            value={`${analytics.improvementScore} / 100`}
            icon={Award}
            tone={analytics.improvementScore >= 75 ? 'profit' : 'warning'}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Log a Mistake</CardTitle>
              <CardDescription>Record rule breaks independently or link them via trades</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Severity</Label>
                  <SelectNative
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as 'low' | 'medium' | 'high')}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </SelectNative>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Mistake Type</Label>
                <SelectNative value={mistakeType} onChange={(e) => setMistakeType(e.target.value)}>
                  {MISTAKE_TYPES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </SelectNative>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Instrument (Optional)</Label>
                  <Input
                    placeholder="e.g. BANKNIFTY"
                    value={instrument}
                    onChange={(e) => setInstrument(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Cost / Impact ({currency})</Label>
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={financialImpact}
                    onChange={(e) => setFinancialImpact(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>What Happened?</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the mistake..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Corrective Action</Label>
                <Input
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  placeholder="How will you prevent it next time?"
                />
              </div>
              <Button type="submit" className="w-full" size="sm">
                <Plus className="h-3.5 w-3.5" /> Record Mistake
              </Button>
            </CardContent>
          </Card>
        </form>

        <div className="lg:col-span-3 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mistake Frequency Chart</CardTitle>
              <CardDescription>Occurrences across all recorded trades and logs</CardDescription>
            </CardHeader>
            <CardContent className="h-[260px]">
              {!analytics || analytics.breakdown.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-10">
                  No mistakes recorded yet — great discipline!
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.breakdown.slice(0, 8)} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis type="number" allowDecimals={false} stroke="#71717a" fontSize={10} />
                    <YAxis type="category" dataKey="type" stroke="#a1a1aa" fontSize={10} width={150} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#101319', border: '1px solid rgba(255,255,255,0.1)', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Standalone Mistake Log</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[320px] overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-xs text-zinc-500">No standalone mistake logs yet.</p>
              ) : (
                logs.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-zinc-100">{l.mistakeType}</span>
                        <Badge
                          variant={
                            l.severity === 'high'
                              ? 'destructive'
                              : l.severity === 'medium'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {l.severity}
                        </Badge>
                        {l.financialImpact > 0 && (
                          <span className="text-red-400 font-medium num">
                            {formatCurrency(-l.financialImpact, currency)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {l.date} {l.instrument && `· ${l.instrument}`}
                      </div>
                      {l.description && <p className="text-zinc-300">{l.description}</p>}
                      {l.correctiveAction && (
                        <p className="text-emerald-400/90">Fix: {l.correctiveAction}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(l.id)}
                      className="text-zinc-500 hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
