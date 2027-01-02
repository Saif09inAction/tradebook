import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Activity,
  Target,
  Award,
  AlertCircle,
  Receipt,
  Flame,
  PlusCircle,
  BookOpen,
  Settings,
  BarChart3,
  Scale,
  ArrowDownRight,
} from 'lucide-react';
import type {
  BehavioralPattern,
  CurrencyCode,
  DashboardMetrics,
  GroupPerformance,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatDateShort, resolveDateRange, type DatePreset } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { DateRangeFilter } from '@/components/shared/DateRangeFilter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface DashboardResponse {
  metrics: DashboardMetrics;
  currentAccountBalance: number;
  startingCapital: number;
  currency: CurrencyCode;
  equityCurve: Array<{ date: string; equity: number; dailyPnL: number; drawdown: number }>;
  monthlyPnL: Array<{ month: string; netPnL: number; trades: number; winRate: number }>;
  profitDistribution: Array<{ range: string; count: number; isProfit: boolean }>;
  breakdown: {
    byInstrument: GroupPerformance[];
    byStrategy: GroupPerformance[];
  };
  patterns: BehavioralPattern[];
  hasAnyTrades: boolean;
}

const tooltipStyle = {
  backgroundColor: '#101319',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '8px',
  fontSize: '12px',
  color: '#f4f4f5',
};

export const DashboardPage: React.FC = () => {
  const { user, settings } = useAuth();
  const navigate = useNavigate();

  const [preset, setPreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currency = data?.currency ?? settings?.currency ?? 'INR';

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const range = resolveDateRange(preset, customFrom, customTo);
        const qs = new URLSearchParams();
        if (range.from) qs.set('from', range.from);
        if (range.to) qs.set('to', range.to);
        const query = qs.toString() ? `?${qs.toString()}` : '';
        const res = await apiRequest<DashboardResponse>(`/api/analytics/dashboard${query}`);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [preset, customFrom, customTo]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-9 w-72" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="surface-card p-6 border-red-500/30 bg-red-500/5 text-sm text-red-300">
        {error ?? 'Dashboard data unavailable.'}
      </div>
    );
  }

  const m = data.metrics;
  const pieData = [
    { name: 'Winning', value: m.winningTrades, color: '#10b981' },
    { name: 'Losing', value: m.losingTrades, color: '#ef4444' },
    { name: 'Breakeven', value: m.breakevenTrades, color: '#71717a' },
  ].filter((x) => x.value > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
            Hi, {user?.displayName || 'Zahid'}
          </h1>
          <p className="hidden sm:block text-xs text-zinc-400 mt-0.5">
            Real-time analytics computed strictly from your recorded trades
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangeFilter
            preset={preset}
            onPresetChange={setPreset}
            customFrom={customFrom}
            customTo={customTo}
            onCustomChange={(f, t) => {
              setCustomFrom(f);
              setCustomTo(t);
            }}
          />
          <Button size="sm" className="hidden md:inline-flex" onClick={() => navigate('/add-trade')}>
            <PlusCircle className="h-4 w-4" /> Log Trade
          </Button>
        </div>
      </div>

      {/* Onboarding card for brand new empty accounts */}
      {!data.hasAnyTrades && (
        <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-[#0f1116] to-[#0f1116] p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <Badge variant="default">Ready to start</Badge>
              <h2 className="text-xl font-bold text-white">
                Set up Zahid TradeBook in 2 minutes
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                No fake demo numbers are shown here. Set your starting capital and brokerage rules,
                then log your first trade to unlock equity curves, behavioral analytics, mistake
                tracking, and automated daily reports.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Button variant="outline" size="sm" onClick={() => navigate('/settings')}>
                <Settings className="h-3.5 w-3.5" /> Configure Capital
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/daily-journal')}>
                <BookOpen className="h-3.5 w-3.5" /> Open Daily Journal
              </Button>
              <Button size="sm" onClick={() => navigate('/add-trade')}>
                <PlusCircle className="h-3.5 w-3.5" /> Add First Trade
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Financial Overview Cards (12 requested) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
        <StatCard
          label="Starting Capital"
          value={formatCurrency(data.startingCapital, currency)}
          icon={Wallet}
        />
        <StatCard
          label="Current Balance"
          value={formatCurrency(data.currentAccountBalance, currency)}
          sublabel={
            data.startingCapital > 0
              ? `${(((data.currentAccountBalance - data.startingCapital) / data.startingCapital) * 100).toFixed(2)}% overall`
              : 'Configure capital in Settings'
          }
          tone={
            data.currentAccountBalance > data.startingCapital
              ? 'profit'
              : data.currentAccountBalance < data.startingCapital
                ? 'loss'
                : 'default'
          }
          icon={Activity}
        />
        <StatCard
          label="Total Profit"
          value={formatCurrency(m.totalProfit, currency)}
          sublabel={`${m.winningTrades} winning trade(s)`}
          tone="profit"
          icon={TrendingUp}
        />
        <StatCard
          label="Total Loss"
          value={formatCurrency(m.totalLoss > 0 ? -m.totalLoss : 0, currency)}
          sublabel={`${m.losingTrades} losing trade(s)`}
          tone={m.totalLoss > 0 ? 'loss' : 'default'}
          icon={TrendingDown}
        />
        <StatCard
          label="Net P/L"
          value={formatCurrency(m.netPnL, currency, { signed: true })}
          sublabel={`Gross: ${formatCurrency(m.grossPnL, currency, { signed: true })}`}
          tone={m.netPnL > 0 ? 'profit' : m.netPnL < 0 ? 'loss' : 'default'}
          icon={Scale}
        />
        <StatCard
          label="Total Brokerage"
          value={formatCurrency(m.totalBrokerage, currency)}
          sublabel={`All charges: ${formatCurrency(m.totalCharges, currency)}`}
          tone="warning"
          icon={Receipt}
        />
        <StatCard
          label="Total Trades"
          value={String(m.totalTrades)}
          sublabel={`${m.closedTrades} closed · ${m.openTrades} open`}
          icon={BarChart3}
        />
        <StatCard
          label="Winning Trades"
          value={String(m.winningTrades)}
          tone="profit"
          icon={Award}
        />
        <StatCard
          label="Losing Trades"
          value={String(m.losingTrades)}
          tone={m.losingTrades > 0 ? 'loss' : 'default'}
          icon={AlertCircle}
        />
        <StatCard
          label="Win Rate"
          value={`${m.winRate}%`}
          sublabel={`Loss rate: ${m.lossRate}%`}
          tone={m.closedTrades === 0 ? 'default' : m.winRate >= 50 ? 'profit' : 'loss'}
          icon={Target}
        />
        <StatCard
          label="Avg Profit / Trade"
          value={formatCurrency(m.avgProfitPerTrade, currency)}
          tone="profit"
          icon={TrendingUp}
        />
        <StatCard
          label="Avg Loss / Trade"
          value={formatCurrency(m.avgLossPerTrade > 0 ? -m.avgLossPerTrade : 0, currency)}
          tone={m.avgLossPerTrade > 0 ? 'loss' : 'default'}
          icon={ArrowDownRight}
        />
      </div>

      {/* Performance Indicators (8 requested) */}
      <div className="surface-card p-3.5 sm:p-5">
        <div className="flex items-center justify-between mb-3 sm:mb-4">
          <h2 className="text-xs sm:text-sm font-semibold text-zinc-100">Performance</h2>
          {m.profitFactor !== undefined && (
            <Badge variant={m.netPnL >= 0 ? 'default' : 'secondary'}>
              PF: {m.profitFactor === null ? '∞' : m.profitFactor}
            </Badge>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Best Trading Day</span>
            <div className="text-sm font-semibold text-emerald-400 num">
              {m.bestTradingDay ? formatCurrency(m.bestTradingDay.netPnL, currency, { signed: true }) : '—'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {m.bestTradingDay ? formatDateShort(m.bestTradingDay.date) : 'No data yet'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Worst Trading Day</span>
            <div className="text-sm font-semibold text-red-400 num">
              {m.worstTradingDay ? formatCurrency(m.worstTradingDay.netPnL, currency, { signed: true }) : '—'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {m.worstTradingDay ? formatDateShort(m.worstTradingDay.date) : 'No data yet'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Biggest Win</span>
            <div className="text-sm font-semibold text-emerald-400 num">
              {m.biggestWinningTrade
                ? formatCurrency(m.biggestWinningTrade.netPnL, currency, { signed: true })
                : '—'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {m.biggestWinningTrade?.instrument ?? 'No wins yet'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Biggest Loss</span>
            <div className="text-sm font-semibold text-red-400 num">
              {m.biggestLosingTrade
                ? formatCurrency(m.biggestLosingTrade.netPnL, currency, { signed: true })
                : '—'}
            </div>
            <div className="text-[10px] text-zinc-500 truncate">
              {m.biggestLosingTrade?.instrument ?? 'No losses yet'}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Avg Risk / Reward</span>
            <div className="text-sm font-semibold text-zinc-100 num">
              {m.avgRiskReward !== null ? `1 : ${m.avgRiskReward}` : '—'}
            </div>
            <div className="text-[10px] text-zinc-500">Expectancy: {formatCurrency(m.expectancy, currency, { signed: true })}</div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Maximum Drawdown</span>
            <div className="text-sm font-semibold text-red-400 num">
              {m.maxDrawdown > 0 ? formatCurrency(-m.maxDrawdown, currency) : formatCurrency(0, currency)}
            </div>
            <div className="text-[10px] text-zinc-500">{m.maxDrawdownPct}% from peak</div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500 flex items-center gap-1">
              <Flame className="h-3 w-3 text-emerald-400" /> Current Win Streak
            </span>
            <div className="text-sm font-semibold text-emerald-400 num">
              {m.currentWinningStreak} trade(s)
            </div>
            <div className="text-[10px] text-zinc-500">Best streak: {m.maxConsecutiveWins}</div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-zinc-500">Current Loss Streak</span>
            <div className="text-sm font-semibold text-red-400 num">
              {m.currentLosingStreak} trade(s)
            </div>
            <div className="text-[10px] text-zinc-500">Max streak: {m.maxConsecutiveLosses}</div>
          </div>
        </div>
      </div>

      {/* Charts Grid (7 requested charts) */}
      {m.closedTrades > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 1. Equity Curve */}
          <Card className="lg:col-span-2">
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle>Equity Curve</CardTitle>
              <CardDescription className="hidden sm:block">Cumulative account balance across trading sessions</CardDescription>
            </CardHeader>
            <CardContent className="h-[220px] sm:h-[280px] p-2 sm:p-5 pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.equityCurve}>
                  <defs>
                    <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                  <YAxis stroke="#71717a" fontSize={11} tickFormatter={(v) => formatCurrency(v, currency, { compact: true })} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [formatCurrency(val, currency), 'Equity']}
                  />
                  <Area type="monotone" dataKey="equity" stroke="#10b981" strokeWidth={2} fill="url(#eqGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 2. Daily P/L */}
          <Card>
            <CardHeader>
              <CardTitle>Daily P/L</CardTitle>
              <CardDescription>Net profit and loss per trading day</CardDescription>
            </CardHeader>
            <CardContent className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.equityCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={10} />
                  <YAxis stroke="#71717a" fontSize={11} />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [formatCurrency(val, currency, { signed: true }), 'Net P/L']}
                  />
                  <Bar dataKey="dailyPnL" radius={[4, 4, 0, 0]}>
                    {data.equityCurve.map((entry, idx) => (
                      <Cell key={idx} fill={entry.dailyPnL >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 3. Monthly P/L */}
          <Card>
            <CardHeader>
              <CardTitle>Monthly Profit / Loss</CardTitle>
              <CardDescription>Aggregated net P/L by month</CardDescription>
            </CardHeader>
            <CardContent className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyPnL}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="month" stroke="#71717a" fontSize={11} />
                  <YAxis stroke="#71717a" fontSize={11} />
                  <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [formatCurrency(val, currency, { signed: true }), 'Net P/L']}
                  />
                  <Bar dataKey="netPnL" radius={[4, 4, 0, 0]}>
                    {data.monthlyPnL.map((entry, idx) => (
                      <Cell key={idx} fill={entry.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 4. Winning vs Losing Trades */}
          <Card>
            <CardHeader className="p-4 sm:p-5 pb-2">
              <CardTitle>Winning vs Losing Trades</CardTitle>
              <CardDescription className="hidden sm:block">Outcome distribution of closed trades</CardDescription>
            </CardHeader>
            <CardContent className="h-[220px] sm:h-[250px] flex flex-col sm:flex-row items-center p-3 sm:p-5 pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={88}
                    paddingAngle={4}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex sm:flex-col gap-3 sm:gap-2 sm:pr-4 shrink-0 pt-2 sm:pt-0">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    <span className="text-zinc-300">{d.name}</span>
                    <span className="font-semibold text-white num">{d.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 5. Profit Distribution */}
          <Card>
            <CardHeader>
              <CardTitle>Profit Distribution</CardTitle>
              <CardDescription>Trade count grouped by Net P/L range</CardDescription>
            </CardHeader>
            <CardContent className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.profitDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="range" stroke="#71717a" fontSize={10} />
                  <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {data.profitDistribution.map((b, idx) => (
                      <Cell key={idx} fill={b.isProfit ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 6. Performance by Instrument */}
          <Card>
            <CardHeader>
              <CardTitle>Performance by Instrument</CardTitle>
              <CardDescription>Top symbols ranked by net P/L</CardDescription>
            </CardHeader>
            <CardContent className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.breakdown.byInstrument.slice(0, 8)}
                  layout="vertical"
                  margin={{ left: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis type="number" stroke="#71717a" fontSize={10} />
                  <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={11} width={96} />
                  <ReferenceLine x={0} stroke="rgba(255,255,255,0.2)" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [formatCurrency(val, currency, { signed: true }), 'Net P/L']}
                  />
                  <Bar dataKey="netPnL" radius={[0, 4, 4, 0]}>
                    {data.breakdown.byInstrument.slice(0, 8).map((entry, idx) => (
                      <Cell key={idx} fill={entry.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 7. Performance by Strategy */}
          <Card>
            <CardHeader>
              <CardTitle>Performance by Strategy</CardTitle>
              <CardDescription>Net P/L generated by each setup</CardDescription>
            </CardHeader>
            <CardContent className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.breakdown.byStrategy.slice(0, 8)}
                  layout="vertical"
                  margin={{ left: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis type="number" stroke="#71717a" fontSize={10} />
                  <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={11} width={110} />
                  <ReferenceLine x={0} stroke="rgba(255,255,255,0.2)" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => [formatCurrency(val, currency, { signed: true }), 'Net P/L']}
                  />
                  <Bar dataKey="netPnL" radius={[0, 4, 4, 0]}>
                    {data.breakdown.byStrategy.slice(0, 8).map((entry, idx) => (
                      <Cell key={idx} fill={entry.netPnL >= 0 ? '#10b981' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="surface-card p-8 text-center">
          <p className="text-xs text-zinc-400">
            Charts will appear automatically once you close your first recorded trade. No placeholder charts are displayed.
          </p>
        </div>
      )}
    </div>
  );
};
