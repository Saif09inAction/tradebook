import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, NotebookPen, PlusCircle } from 'lucide-react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  addMonths,
  subMonths,
} from 'date-fns';
import type { DailyJournal, Trade } from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface CalendarDay {
  date: string;
  tradesCount: number;
  totalProfit: number;
  totalLoss: number;
  netPnL: number;
  brokerage: number;
  mistakes: string[];
  hasNotes: boolean;
  trades: Trade[];
  journalNotes: DailyJournal | null;
}

interface CalendarResponse {
  year: number;
  month: number;
  days: CalendarDay[];
  summary: {
    netPnL: number;
    totalTrades: number;
    winRate: number;
    totalProfit: number;
    totalLoss: number;
    totalCharges: number;
    profitableDays: number;
    losingDays: number;
  };
}

export const CalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [cursor, setCursor] = useState(new Date());
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth() + 1;

  useEffect(() => {
    const load = async () => {
      const res = await apiRequest<CalendarResponse>(
        `/api/analytics/calendar?year=${year}&month=${month}`,
      );
      setData(res);
    };
    void load();
  }, [year, month]);

  const monthStart = startOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
  const cells = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const dayMap = new Map((data?.days ?? []).map((d) => [d.date, d]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-white">Calendar</h1>
          <p className="hidden sm:block text-xs text-zinc-400 mt-0.5">
            Green for profitable sessions, red for losing sessions, grey for no trades
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
          <Button variant="outline" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => setCursor((c) => subMonths(c, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="flex-1 sm:flex-none sm:min-w-[140px] text-center text-sm font-semibold text-white">
            {format(cursor, 'MMM yyyy')}
          </span>
          <Button variant="outline" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => setCursor((c) => addMonths(c, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => setCursor(new Date())}>
            Today
          </Button>
        </div>
      </div>

      {/* Monthly Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Monthly Net P/L</div>
            <div
              className={cn(
                'text-base font-bold num mt-1',
                data.summary.netPnL > 0
                  ? 'text-emerald-400'
                  : data.summary.netPnL < 0
                    ? 'text-red-400'
                    : 'text-zinc-200',
              )}
            >
              {formatCurrency(data.summary.netPnL, currency, { signed: true })}
            </div>
          </div>
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Total Trades</div>
            <div className="text-base font-bold num text-white mt-1">{data.summary.totalTrades}</div>
          </div>
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Win Rate</div>
            <div className="text-base font-bold num text-white mt-1">{data.summary.winRate}%</div>
          </div>
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Green Days</div>
            <div className="text-base font-bold num text-emerald-400 mt-1">
              {data.summary.profitableDays}
            </div>
          </div>
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Red Days</div>
            <div className="text-base font-bold num text-red-400 mt-1">
              {data.summary.losingDays}
            </div>
          </div>
          <div className="surface-card p-3.5">
            <div className="text-[10px] uppercase text-zinc-500">Charges</div>
            <div className="text-base font-bold num text-amber-300 mt-1">
              {formatCurrency(data.summary.totalCharges, currency)}
            </div>
          </div>
        </div>
      )}

      {/* Calendar Grid */}
      <div className="surface-card overflow-hidden">
        <div className="grid grid-cols-7 border-b border-white/[0.07] bg-white/[0.02] text-center text-[11px] font-medium uppercase tracking-wider text-zinc-400 py-2.5">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-white/[0.05]">
          {cells.map((dt) => {
            const iso = format(dt, 'yyyy-MM-dd');
            const info = dayMap.get(iso);
            const inMonth = isSameMonth(dt, cursor);
            const hasTrades = info && info.tradesCount > 0;
            const isGreen = hasTrades && info.netPnL > 0;
            const isRed = hasTrades && info.netPnL < 0;

            return (
              <button
                key={iso}
                type="button"
                onClick={() =>
                  setSelectedDay(
                    info ?? {
                      date: iso,
                      tradesCount: 0,
                      totalProfit: 0,
                      totalLoss: 0,
                      netPnL: 0,
                      brokerage: 0,
                      mistakes: [],
                      hasNotes: false,
                      trades: [],
                      journalNotes: null,
                    },
                  )
                }
                className={cn(
                  'min-h-[58px] sm:min-h-[104px] p-1 sm:p-2 text-left flex flex-col justify-between transition-colors overflow-hidden',
                  !inMonth && 'opacity-30',
                  isGreen
                    ? 'bg-emerald-500/[0.11] hover:bg-emerald-500/[0.18]'
                    : isRed
                      ? 'bg-red-500/[0.11] hover:bg-red-500/[0.18]'
                      : 'bg-white/[0.01] hover:bg-white/[0.04]',
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-medium text-zinc-300">{format(dt, 'd')}</span>
                  {info?.hasNotes && (
                    <NotebookPen className="h-3 w-3 text-emerald-400/70" />
                  )}
                </div>

                {hasTrades ? (
                  <div className="mt-1 min-w-0">
                    <div
                      className={cn(
                        'text-[9px] sm:text-xs font-bold num truncate',
                        isGreen ? 'text-emerald-400' : isRed ? 'text-red-400' : 'text-zinc-200',
                      )}
                    >
                      {formatCurrency(info.netPnL, currency, { signed: true, compact: true })}
                    </div>
                    <div className="hidden sm:block text-[10px] text-zinc-400 mt-0.5">
                      {info.tradesCount} trade{info.tradesCount === 1 ? '' : 's'}
                    </div>
                  </div>
                ) : (
                  <div className="hidden sm:block text-[10px] text-zinc-600">No trades</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Modal */}
      <Dialog open={Boolean(selectedDay)} onOpenChange={(o) => !o && setSelectedDay(null)}>
        <DialogContent className="max-w-2xl">
          {selectedDay && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedDay.date} — Session Breakdown</DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Trades</div>
                  <div className="text-white font-semibold num mt-0.5">{selectedDay.tradesCount}</div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Profit</div>
                  <div className="text-emerald-400 font-semibold num mt-0.5">
                    {formatCurrency(selectedDay.totalProfit, currency)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Loss</div>
                  <div className="text-red-400 font-semibold num mt-0.5">
                    {formatCurrency(selectedDay.totalLoss ? -selectedDay.totalLoss : 0, currency)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Net P/L</div>
                  <div
                    className={cn(
                      'font-semibold num mt-0.5',
                      selectedDay.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                    )}
                  >
                    {formatCurrency(selectedDay.netPnL, currency, { signed: true })}
                  </div>
                </div>
              </div>

              {selectedDay.mistakes.length > 0 && (
                <div className="mt-2">
                  <div className="text-[11px] text-zinc-400 mb-1.5">Mistakes Logged</div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDay.mistakes.map((m) => (
                      <Badge key={m} variant="destructive">{m}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {selectedDay.journalNotes && (
                <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3 text-xs space-y-1.5 mt-2">
                  <div className="font-medium text-zinc-200">Daily Journal Notes</div>
                  {selectedDay.journalNotes.marketOpeningNotes && (
                    <p className="text-zinc-400">
                      <span className="text-zinc-300">Opening:</span> {selectedDay.journalNotes.marketOpeningNotes}
                    </p>
                  )}
                  {selectedDay.journalNotes.whatDidILearn && (
                    <p className="text-emerald-300">
                      <span className="text-zinc-300">Learned:</span> {selectedDay.journalNotes.whatDidILearn}
                    </p>
                  )}
                </div>
              )}

              {selectedDay.trades.length > 0 && (
                <div className="space-y-1.5 mt-2">
                  <div className="text-[11px] text-zinc-400">Trades</div>
                  <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.07]">
                    {selectedDay.trades.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => navigate(`/edit-trade/${t.id}`)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-white/[0.04]"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant={t.side === 'BUY' ? 'default' : 'destructive'}>{t.side}</Badge>
                          <span className="text-zinc-100 font-medium">{t.instrument}</span>
                        </div>
                        <span
                          className={cn(
                            'font-semibold num',
                            t.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                          )}
                        >
                          {formatCurrency(t.netPnL, currency, { signed: true })}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/daily-journal?date=${selectedDay.date}`)}
                >
                  <NotebookPen className="h-3.5 w-3.5" /> Open Daily Journal
                </Button>
                <Button size="sm" onClick={() => navigate(`/add-trade?date=${selectedDay.date}`)}>
                  <PlusCircle className="h-3.5 w-3.5" /> Add Trade
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
