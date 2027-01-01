import React, { useState } from 'react';
import { Sparkles, Send, Loader2, ShieldCheck } from 'lucide-react';
import type { InsightAnswer } from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const SUGGESTED = [
  'Why am I losing money?',
  'Which strategy performs best?',
  'What is my biggest trading mistake?',
  'Which instrument gives me the highest profit?',
  'Am I overtrading?',
  'How much brokerage am I paying?',
  'What is my monthly win rate?',
  'Am I improving compared with last month?',
  'Which days are most profitable?',
];

type InsightItem = InsightAnswer & { aiEnhanced?: boolean };

export const InsightsPage: React.FC = () => {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(false);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setQuestion('');
    try {
      const res = await apiRequest<{ insight: InsightItem }>('/api/analytics/insights', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [res.insight, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-emerald-400" /> Zahid's Trading Insights
        </h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Deterministic journal analyst — answers strictly from your recorded trades and mistake logs
        </p>
      </div>

      {/* Prompt bar */}
      <Card className="border-emerald-500/20">
        <CardContent className="p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(question);
            }}
            className="flex gap-2"
          >
            <Input
              placeholder="Ask anything about your trading performance, mistakes, or habits..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="h-10"
            />
            <Button type="submit" disabled={loading || !question.trim()} className="h-10 px-5">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Ask
            </Button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.map((s) => (
              <button
                key={s}
                type="button"
                disabled={loading}
                onClick={() => void ask(s)}
                className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Answers */}
      <div className="space-y-4">
        {history.length === 0 ? (
          <div className="surface-card p-8 text-center text-xs text-zinc-400 space-y-2">
            <Sparkles className="h-6 w-6 text-emerald-400 mx-auto" />
            <p>Click any suggested question above or type your own to analyse your journal history.</p>
          </div>
        ) : (
          history.map((item, idx) => (
            <Card key={idx} className="animate-fade-in">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-300">Q: {item.question}</div>
                  <Badge variant={item.aiEnhanced ? 'default' : 'secondary'}>
                    {item.aiEnhanced ? 'Gemini AI' : 'Deterministic'}
                  </Badge>
                </div>
                <p className="text-sm text-zinc-100 leading-relaxed">{item.answer}</p>

                {item.highlights.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.highlights.map((h) => (
                      <div
                        key={h.label}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs"
                      >
                        <span className="text-zinc-500 mr-1.5">{h.label}:</span>
                        <span
                          className={cn(
                            'font-semibold num',
                            h.tone === 'positive'
                              ? 'text-emerald-400'
                              : h.tone === 'negative'
                                ? 'text-red-400'
                                : 'text-zinc-100',
                          )}
                        >
                          {h.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 pt-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-500/80" />
                  {item.disclaimer} ({item.evidenceCount} record(s) analysed)
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
