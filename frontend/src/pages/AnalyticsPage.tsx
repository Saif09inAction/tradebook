import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Sparkles, AlertTriangle, CheckCircle2, Info, BarChart3 } from 'lucide-react';
import type {
  BehavioralPattern,
  DashboardMetrics,
  GroupPerformance,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface AnalyticsData {
  metrics: DashboardMetrics;
  breakdown: {
    byInstrument: GroupPerformance[];
    byStrategy: GroupPerformance[];
    bySegment: GroupPerformance[];
    byDayOfWeek: GroupPerformance[];
    byMarketCondition: GroupPerformance[];
    byEntryHour: GroupPerformance[];
    byExitHour: GroupPerformance[];
  };
  patterns: BehavioralPattern[];
}

const tooltipStyle = {
  backgroundColor: '#101319',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#f4f4f5',
};

export const AnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiRequest<AnalyticsData>('/api/analytics/dashboard');
        setData(res);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-xs text-zinc-400">Analyzing your trading history...</div>;
  }

  if (!data || data.metrics.closedTrades === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Not enough closed trades yet"
        description="Log and close trades in your journal to unlock Profit Factor, Expectancy, weekday performance, entry-hour edge, and automated behavioral pattern detection."
        actionLabel="Add Trade"
        onAction={() => navigate('/add-trade')}
      />
    );
  }

  const m = data.metrics;
  const b = data.breakdown;

  const renderPerfTable = (title: string, rows: GroupPerformance[]) => (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-y border-white/[0.06] text-[10px] uppercase text-zinc-500">
              <th className="py-2 px-4 text-left">Name</th>
              <th className="py-2 px-3 text-right">Trades</th>
              <th className="py-2 px-3 text-right">Win Rate</th>
              <th className="py-2 px-4 text-right">Net P/L</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((r) => (
              <tr key={r.name}>
                <td className="py-2.5 px-4 text-zinc-200 font-medium">{r.name}</td>
                <td className="py-2.5 px-3 text-right num text-zinc-400">{r.trades}</td>
                <td className="py-2.5 px-3 text-right num text-zinc-300">{r.winRate}%</td>
                <td
                  className={cn(
                    'py-2.5 px-4 text-right font-semibold num',
                    r.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                  )}
                >
                  {formatCurrency(r.netPnL, currency, { signed: true })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Performance Analytics</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Deterministic statistical breakdown and behavioral pattern detection
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => navigate('/insights')}>
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" /> Ask Trading Insights
        </Button>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <StatCard
          label="Profit Factor"
          value={m.profitFactor === null ? '∞' : String(m.profitFactor)}
          tone={(m.profitFactor ?? 2) >= 1.2 ? 'profit' : 'loss'}
        />
        <StatCard
          label="Expectancy"
          value={formatCurrency(m.expectancy, currency, { signed: true })}
          sublabel="Expected P/L per trade"
          tone={m.expectancy >= 0 ? 'profit' : 'loss'}
        />
        <StatCard
          label="Recovery Factor"
          value={m.recoveryFactor === null ? '∞' : String(m.recoveryFactor)}
          sublabel={`Max DD: ${formatCurrency(m.maxDrawdown, currency)}`}
          tone={(m.recoveryFactor ?? 1) >= 1 ? 'profit' : 'default'}
        />
        <StatCard
          label="Max Win / Loss Streak"
          value={`${m.maxConsecutiveWins}W / ${m.maxConsecutiveLosses}L`}
          sublabel={`Avg R:R ${m.avgRiskReward !== null ? `1:${m.avgRiskReward}` : '—'}`}
        />
      </div>

      {/* Automated Behavioral Patterns */}
      <Card>
        <CardHeader>
          <CardTitle>Detected Behavioral Patterns</CardTitle>
          <CardDescription>
            Identified strictly from your actual recorded trades — never guessed
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.patterns.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No strong warning or edge patterns detected yet. Keep logging detailed trades (entry time, stop loss, mistakes) to unlock deeper pattern recognition.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.patterns.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    'rounded-xl border p-4 space-y-1.5',
                    p.severity === 'danger'
                      ? 'border-red-500/30 bg-red-500/[0.06]'
                      : p.severity === 'warning'
                        ? 'border-amber-500/30 bg-amber-500/[0.06]'
                        : p.severity === 'positive'
                          ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                          : 'border-white/10 bg-white/[0.03]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      {p.severity === 'positive' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : p.severity === 'info' ? (
                        <Info className="h-4 w-4 text-sky-400" />
                      ) : (
                        <AlertTriangle
                          className={cn(
                            'h-4 w-4',
                            p.severity === 'danger' ? 'text-red-400' : 'text-amber-300',
                          )}
                        />
                      )}
                      {p.title}
                    </div>
                    {p.metricValue && <Badge variant="secondary">{p.metricValue}</Badge>}
                  </div>
                  <p className="text-[11px] text-zinc-300">{p.evidence}</p>
                  <p className="text-[11px] text-zinc-400 italic">Tip: {p.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Weekday & Entry Hour charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Performance by Day of Week</CardTitle>
          </CardHeader>
          <CardContent className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={b.byDayOfWeek}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="netPnL" radius={[4, 4, 0, 0]}>
                  {b.byDayOfWeek.map((entry, idx) => (
                    <Cell key={idx} fill={entry.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Performance by Entry Hour</CardTitle>
          </CardHeader>
          <CardContent className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={b.byEntryHour}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="netPnL" radius={[4, 4, 0, 0]}>
                  {b.byEntryHour.map((entry, idx) => (
                    <Cell key={idx} fill={entry.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detailed breakdown tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderPerfTable('By Instrument', b.byInstrument)}
        {renderPerfTable('By Strategy', b.byStrategy)}
        {renderPerfTable('By Market Segment', b.bySegment)}
        {renderPerfTable('By Market Condition', b.byMarketCondition)}
      </div>
    </div>
  );
};
