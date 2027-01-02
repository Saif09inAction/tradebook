import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  PlusCircle,
  Download,
  Pencil,
  Copy,
  Trash2,
  Eye,
  BookOpen,
  NotebookPen,
  ChevronLeft,
  ChevronRight,
  Link2,
} from 'lucide-react';
import { SEGMENT_OPTIONS, type Trade } from '@tradebook/shared';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatCurrency, formatDateShort } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/select';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';

interface TradesResponse {
  trades: Trade[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const TradeJournalPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { settings, refreshBalance } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [trades, setTrades] = useState<Trade[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [outcome, setOutcome] = useState('all');
  const [segment, setSegment] = useState('all');
  const [side, setSide] = useState('all');

  const [viewTrade, setViewTrade] = useState<Trade | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTrades = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (outcome !== 'all') qs.set('outcome', outcome);
      if (segment !== 'all') qs.set('segment', segment);
      if (side !== 'all') qs.set('side', side);

      const res = await apiRequest<TradesResponse>(`/api/trades?${qs.toString()}`);
      setTrades(res.trades);
      setTotalPages(res.pagination.totalPages);
      setTotal(res.pagination.total);
    } finally {
      setLoading(false);
    }
  }, [page, search, outcome, segment, side]);

  useEffect(() => {
    void loadTrades();
  }, [loadTrades]);

  const handleDuplicate = async (id: string) => {
    await apiRequest(`/api/trades/${id}/duplicate`, { method: 'POST' });
    await Promise.all([loadTrades(), refreshBalance()]);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/trades/${deleteId}`, { method: 'DELETE' });
      setDeleteId(null);
      await Promise.all([loadTrades(), refreshBalance()]);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-white">Trade Journal</h1>
          <p className="hidden sm:block text-xs text-zinc-400 mt-0.5">
            {total} recorded trade{total === 1 ? '' : 's'} with full P/L breakdown and attachments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/brokers')}>
            <Link2 className="h-3.5 w-3.5 text-emerald-400" /> <span className="hidden sm:inline">Sync Broker</span><span className="sm:hidden">Sync</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/daily-journal')}>
            <NotebookPen className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Daily Notebook</span><span className="sm:hidden">Notes</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => apiDownload('/api/trades/export/csv', 'zahid-tradebook-trades.csv')}
          >
            <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Export CSV</span><span className="sm:hidden">CSV</span>
          </Button>
          <Button size="sm" className="hidden md:inline-flex" onClick={() => navigate('/add-trade')}>
            <PlusCircle className="h-3.5 w-3.5" /> Add Trade
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-3 sm:p-3.5 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-2.5" />
          <Input
            placeholder="Search symbol, strategy..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="pl-8 text-xs"
          />
        </div>
        <SelectNative
          value={outcome}
          onChange={(e) => {
            setPage(1);
            setOutcome(e.target.value);
          }}
          className="text-xs"
        >
          <option value="all">All Outcomes</option>
          <option value="Profit">Profit</option>
          <option value="Loss">Loss</option>
          <option value="Breakeven">Breakeven</option>
          <option value="Open">Open</option>
        </SelectNative>
        <SelectNative
          value={segment}
          onChange={(e) => {
            setPage(1);
            setSegment(e.target.value);
          }}
          className="text-xs"
        >
          <option value="all">All Segments</option>
          {SEGMENT_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </SelectNative>
        <SelectNative
          value={side}
          onChange={(e) => {
            setPage(1);
            setSide(e.target.value);
          }}
          className="text-xs"
        >
          <option value="all">Buy & Sell</option>
          <option value="BUY">BUY / Long</option>
          <option value="SELL">SELL / Short</option>
        </SelectNative>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : trades.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No trades found"
          description="Log your first trade to start tracking exact P/L, brokerage, R:R, psychology, and mistakes."
          actionLabel="Add First Trade"
          onAction={() => navigate('/add-trade')}
        />
      ) : (
        <>
          {/* Mobile Native Trade Cards (md:hidden) */}
          <div className="md:hidden space-y-2.5">
            {trades.map((t) => (
              <div
                key={t.id}
                onClick={() => setViewTrade(t)}
                className="surface-card p-3.5 active:scale-[0.99] transition-transform"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-white truncate">{t.instrument}</span>
                      <Badge variant={t.side === 'BUY' ? 'default' : 'destructive'} className="text-[9px] px-1.5 py-0">
                        {t.side}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      {formatDateShort(t.tradeDate)} · {t.segment}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={cn(
                        'text-sm font-bold num',
                        t.netPnL > 0 ? 'text-emerald-400' : t.netPnL < 0 ? 'text-red-400' : 'text-zinc-300',
                      )}
                    >
                      {formatCurrency(t.netPnL, currency, { signed: true })}
                    </div>
                    <div className="text-[10px] text-zinc-500 num">
                      {formatCurrency(t.entryPrice, currency)} → {t.exitPrice !== null ? formatCurrency(t.exitPrice, currency) : 'Open'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-white/[0.05]">
                  <span className="text-[10px] text-zinc-500 truncate">
                    Qty {t.quantity}{t.lotSize > 1 ? ` ×${t.lotSize}` : ''} · {t.strategy}
                  </span>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => navigate(`/edit-trade/${t.id}`)}
                      className="p-1.5 rounded-lg bg-white/[0.04] text-zinc-300"
                      aria-label="Edit trade"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(t.id)}
                      className="p-1.5 rounded-lg bg-white/[0.04] text-zinc-300"
                      aria-label="Duplicate trade"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(t.id)}
                      className="p-1.5 rounded-lg bg-red-500/10 text-red-400"
                      aria-label="Delete trade"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
                <span>Page {page} / {totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Prev
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Table (unchanged on md+) */}
          <div className="hidden md:block surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.02] text-left text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-3 font-medium">Instrument</th>
                  <th className="py-3 px-3 font-medium">Side</th>
                  <th className="py-3 px-3 font-medium">Segment</th>
                  <th className="py-3 px-3 font-medium text-right">Entry</th>
                  <th className="py-3 px-3 font-medium text-right">Exit</th>
                  <th className="py-3 px-3 font-medium text-right">Qty</th>
                  <th className="py-3 px-3 font-medium text-right">Charges</th>
                  <th className="py-3 px-3 font-medium text-right">Net P/L</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {trades.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.025] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap text-zinc-300">
                      {formatDateShort(t.tradeDate)}
                      {t.entryTime && (
                        <div className="text-[10px] text-zinc-500">{t.entryTime}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium text-zinc-100">
                      {t.instrument}
                      <div className="text-[10px] text-zinc-500">{t.strategy}</div>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={t.side === 'BUY' ? 'default' : 'destructive'}>
                        {t.side}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-zinc-400">{t.segment}</td>
                    <td className="py-3 px-3 text-right num text-zinc-200">
                      {formatCurrency(t.entryPrice, currency)}
                    </td>
                    <td className="py-3 px-3 text-right num text-zinc-200">
                      {t.exitPrice !== null ? formatCurrency(t.exitPrice, currency) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right num text-zinc-300">
                      {t.quantity}
                      {t.lotSize > 1 && <span className="text-[10px] text-zinc-500"> ×{t.lotSize}</span>}
                    </td>
                    <td className="py-3 px-3 text-right num text-zinc-400">
                      {formatCurrency(t.brokerage + t.otherCharges, currency)}
                    </td>
                    <td
                      className={cn(
                        'py-3 px-3 text-right font-semibold num whitespace-nowrap',
                        t.netPnL > 0
                          ? 'text-emerald-400'
                          : t.netPnL < 0
                            ? 'text-red-400'
                            : 'text-zinc-300',
                      )}
                    >
                      {formatCurrency(t.netPnL, currency, { signed: true })}
                    </td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          t.outcome === 'Profit'
                            ? 'default'
                            : t.outcome === 'Loss'
                              ? 'destructive'
                              : t.outcome === 'Open'
                                ? 'info'
                                : 'secondary'
                        }
                      >
                        {t.outcome}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewTrade(t)}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          title="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/edit-trade/${t.id}`)}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-emerald-400"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(t.id)}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-sky-400"
                          title="Duplicate"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(t.id)}
                          className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-red-400"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06] text-xs text-zinc-400">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
        </>
      )}

      {/* View Trade Modal */}
      <Dialog open={Boolean(viewTrade)} onOpenChange={(o) => !o && setViewTrade(null)}>
        <DialogContent className="max-w-2xl">
          {viewTrade && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{viewTrade.instrument}</span>
                  <Badge variant={viewTrade.side === 'BUY' ? 'default' : 'destructive'}>
                    {viewTrade.side}
                  </Badge>
                </DialogTitle>
                <p className="text-xs text-zinc-400">
                  {formatDateShort(viewTrade.tradeDate)} · {viewTrade.exchange} · {viewTrade.segment} · {viewTrade.strategy}
                </p>
              </DialogHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Entry</div>
                  <div className="font-semibold text-zinc-100 num mt-0.5">
                    {formatCurrency(viewTrade.entryPrice, currency)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Exit</div>
                  <div className="font-semibold text-zinc-100 num mt-0.5">
                    {viewTrade.exitPrice !== null ? formatCurrency(viewTrade.exitPrice, currency) : 'Open'}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Gross P/L</div>
                  <div className={cn('font-semibold num mt-0.5', viewTrade.grossPnL >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {formatCurrency(viewTrade.grossPnL, currency, { signed: true })}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] p-3">
                  <div className="text-zinc-500">Net P/L</div>
                  <div className={cn('font-semibold num mt-0.5', viewTrade.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {formatCurrency(viewTrade.netPnL, currency, { signed: true })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs mt-2">
                {viewTrade.entryReason && (
                  <div>
                    <div className="text-zinc-500 mb-1">Entry Reason</div>
                    <p className="text-zinc-200">{viewTrade.entryReason}</p>
                  </div>
                )}
                {viewTrade.exitReason && (
                  <div>
                    <div className="text-zinc-500 mb-1">Exit Reason</div>
                    <p className="text-zinc-200">{viewTrade.exitReason}</p>
                  </div>
                )}
                {viewTrade.lessonsLearned && (
                  <div className="sm:col-span-2">
                    <div className="text-zinc-500 mb-1">Lessons Learned</div>
                    <p className="text-emerald-300">{viewTrade.lessonsLearned}</p>
                  </div>
                )}
                {viewTrade.mistakes?.length > 0 && (
                  <div className="sm:col-span-2">
                    <div className="text-zinc-500 mb-1.5">Mistakes</div>
                    <div className="flex flex-wrap gap-1.5">
                      {viewTrade.mistakes.map((m) => (
                        <Badge key={m} variant="destructive">{m}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                {viewTrade.attachments?.length > 0 && (
                  <div className="sm:col-span-2">
                    <div className="text-zinc-500 mb-1.5">Attachments</div>
                    <div className="flex flex-wrap gap-2">
                      {viewTrade.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline border border-white/10 rounded-md px-2.5 py-1 text-[11px]"
                        >
                          {att.name} ({att.category})
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(o) => !o && setDeleteId(null)}
        title="Delete trade?"
        description="This action permanently removes this trade record and recalculates your analytics. This cannot be undone."
        confirmLabel="Delete Trade"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
};
