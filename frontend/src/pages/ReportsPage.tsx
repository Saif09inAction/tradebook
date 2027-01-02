import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileText, Download, Trash2, Sparkles, Loader2 } from 'lucide-react';
import type { GeneratedReport, ReportType } from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, downloadBlob, formatCurrency, todayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

export const ReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'INR';

  const [reports, setReports] = useState<GeneratedReport[]>([]);
  const [selected, setSelected] = useState<GeneratedReport | null>(null);
  const [type, setType] = useState<ReportType>('daily');
  const [date, setDate] = useState(todayISO());
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    const res = await apiRequest<{ reports: GeneratedReport[] }>('/api/reports');
    setReports(res.reports);
    if (!selected && res.reports.length > 0) setSelected(res.reports[0]);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiRequest<{ report: GeneratedReport }>('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ type, date }),
      });
      setSelected(res.report);
      await load();
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/reports/${id}`, { method: 'DELETE' });
    if (selected?.id === id) setSelected(null);
    await load();
  };

  const exportPDF = (r: GeneratedReport) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Trade Book', 14, 18);
    doc.setFontSize(12);
    doc.text(r.title, 14, 26);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Period: ${r.periodStart} to ${r.periodEnd} · Generated ${r.createdAt.slice(0, 10)}`, 14, 32);

    autoTable(doc, {
      startY: 38,
      head: [['Metric', 'Value']],
      body: [
        ['Total Trades', String(r.summary.totalTrades)],
        ['Winning / Losing / Breakeven', `${r.summary.winningTrades} / ${r.summary.losingTrades} / ${r.summary.breakevenTrades}`],
        ['Win Rate', `${r.summary.winRate}%`],
        ['Gross P/L', formatCurrency(r.summary.grossPnL, currency, { signed: true })],
        ['Total Brokerage & Charges', formatCurrency(r.summary.totalCharges, currency)],
        ['Net P/L', formatCurrency(r.summary.netPnL, currency, { signed: true })],
        ['Avg Win / Avg Loss', `${formatCurrency(r.summary.avgWin, currency)} / ${formatCurrency(r.summary.avgLoss, currency)}`],
        ['Closing Balance', formatCurrency(r.summary.closingBalance, currency)],
        ['Max Drawdown', formatCurrency(r.summary.maxDrawdown, currency)],
        ['Risk Management Score', `${r.analysis.riskManagementScore}/100`],
      ],
    });

    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
    doc.setFontSize(11);
    doc.setTextColor(0);
    doc.text('Personal Feedback', 14, finalY + 12);
    doc.setFontSize(9);
    let y = finalY + 19;
    for (const line of r.feedback) {
      const wrapped = doc.splitTextToSize(`• ${line}`, 180);
      doc.text(wrapped, 14, y);
      y += wrapped.length * 5 + 2;
    }

    doc.setFontSize(8);
    doc.setTextColor(130);
    doc.text('Built by Saif Salmani — Trade Book', 14, 287);
    doc.save(`${r.id}.pdf`);
  };

  const exportCSV = (r: GeneratedReport) => {
    const rows = [
      ['Title', r.title],
      ['Period Start', r.periodStart],
      ['Period End', r.periodEnd],
      ['Total Trades', r.summary.totalTrades],
      ['Winning Trades', r.summary.winningTrades],
      ['Losing Trades', r.summary.losingTrades],
      ['Win Rate %', r.summary.winRate],
      ['Gross P/L', r.summary.grossPnL],
      ['Total Charges', r.summary.totalCharges],
      ['Net P/L', r.summary.netPnL],
      ['Closing Balance', r.summary.closingBalance],
      ['Risk Score', r.analysis.riskManagementScore],
      ['Most Common Mistake', r.analysis.mostCommonMistake?.type ?? 'None'],
    ];
    const csv = rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${r.id}.csv`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Automated Reports</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Generate data-backed Daily, Weekly, Monthly, and Yearly performance reviews
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate('/insights')}>
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" /> Ask Trading Insights
        </Button>
      </div>

      {/* Generator Card */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label>Report Type</Label>
            <SelectNative
              value={type}
              onChange={(e) => setType(e.target.value as ReportType)}
              className="w-[150px]"
            >
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Report</option>
              <option value="monthly">Monthly Report</option>
              <option value="yearly">Yearly Report</option>
            </SelectNative>
          </div>
          <div className="space-y-1.5">
            <Label>Reference Date</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-[160px]" />
          </div>
          <Button size="sm" onClick={handleGenerate} disabled={generating}>
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            Generate Report
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Saved list */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Saved Reports ({reports.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
            {reports.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">No reports generated yet.</p>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={cn(
                    'rounded-lg border p-3 cursor-pointer transition-colors flex items-start justify-between gap-2',
                    selected?.id === r.id
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]',
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">{r.title}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="uppercase text-[9px]">{r.type}</Badge>
                      <span
                        className={cn(
                          'text-[11px] font-semibold num',
                          r.summary.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                        )}
                      >
                        {formatCurrency(r.summary.netPnL, currency, { signed: true })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(r.id);
                    }}
                    className="text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Report viewer */}
        <Card className="lg:col-span-2">
          {!selected ? (
            <CardContent className="py-16 text-center text-xs text-zinc-500">
              Select a report or generate a new one to inspect full performance metrics and feedback.
            </CardContent>
          ) : (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{selected.title}</CardTitle>
                  <CardDescription>
                    Period: {selected.periodStart} → {selected.periodEnd}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <Button variant="outline" size="sm" onClick={() => exportCSV(selected)}>
                    <Download className="h-3.5 w-3.5" /> CSV
                  </Button>
                  <Button size="sm" onClick={() => exportPDF(selected)}>
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg bg-white/[0.03] p-3">
                    <div className="text-zinc-500">Net P/L</div>
                    <div
                      className={cn(
                        'text-base font-bold num mt-1',
                        selected.summary.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400',
                      )}
                    >
                      {formatCurrency(selected.summary.netPnL, currency, { signed: true })}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-3">
                    <div className="text-zinc-500">Win Rate</div>
                    <div className="text-base font-bold text-white num mt-1">
                      {selected.summary.winRate}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-3">
                    <div className="text-zinc-500">Charges</div>
                    <div className="text-base font-bold text-amber-300 num mt-1">
                      {formatCurrency(selected.summary.totalCharges, currency)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-3">
                    <div className="text-zinc-500">Risk Score</div>
                    <div className="text-base font-bold text-emerald-300 num mt-1">
                      {selected.analysis.riskManagementScore}/100
                    </div>
                  </div>
                </div>

                {/* Analysis highlights */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-white/[0.06] p-3 space-y-1.5">
                    <div className="font-semibold text-zinc-200">Trading Analysis</div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Best Trade</span>
                      <span className="text-emerald-400 num">
                        {selected.analysis.bestTrade
                          ? `${selected.analysis.bestTrade.instrument} (${formatCurrency(selected.analysis.bestTrade.netPnL, currency, { signed: true })})`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Worst Trade</span>
                      <span className="text-red-400 num">
                        {selected.analysis.worstTrade
                          ? `${selected.analysis.worstTrade.instrument} (${formatCurrency(selected.analysis.worstTrade.netPnL, currency, { signed: true })})`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Top Instrument</span>
                      <span className="text-zinc-200">
                        {selected.analysis.mostProfitableInstrument?.name ?? '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Closing Balance</span>
                      <span className="text-zinc-100 num font-semibold">
                        {formatCurrency(selected.summary.closingBalance, currency)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/[0.06] p-3 space-y-1.5">
                    <div className="font-semibold text-zinc-200">Mistake & Risk Audit</div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Common Mistake</span>
                      <span className="text-amber-300 truncate max-w-[160px]">
                        {selected.analysis.mostCommonMistake?.type ?? 'None'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Biggest Mistake</span>
                      <span className="text-red-400 truncate max-w-[160px]">
                        {selected.analysis.biggestMistake?.type ?? 'None'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Trades w/o SL</span>
                      <span className="text-zinc-200 num">{selected.analysis.tradesWithoutStopLoss}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Overtrading Days</span>
                      <span className="text-zinc-200 num">{selected.analysis.overtradingDays.length}</span>
                    </div>
                  </div>
                </div>

                {/* Personal Feedback */}
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-emerald-300">Personal Feedback</div>
                  {selected.feedback.map((line, i) => (
                    <p key={i} className="text-xs text-zinc-200 leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
};
