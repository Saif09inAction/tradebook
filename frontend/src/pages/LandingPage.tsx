import React from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Sparkles,
  BookOpen,
  Calculator,
  Calendar,
  Brain,
  AlertTriangle,
  Eye,
  FileText,
  ShieldCheck,
  ArrowRight,
  BarChart3,
  Smartphone,
  Mail,
  Globe,
  CheckCircle2,
  Lock,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const FEATURES = [
  {
    icon: BookOpen,
    title: '30-Second Trade Journal',
    desc: 'Log Equity, Intraday, Swing, Options & Futures with lot sizes, partial exits, entry/exit reasons, and chart screenshots.',
  },
  {
    icon: Calculator,
    title: 'Exact P/L & Brokerage Math',
    desc: 'Automatic Gross vs Net P/L, STT, exchange fees, GST, stamp duty, return %, and real Risk/Reward ratio as you type.',
  },
  {
    icon: Calendar,
    title: 'Daily Notebook & Calendar',
    desc: 'Pre-market goals, daily risk limits, observations, and a green/red/grey monthly calendar with instant session drills.',
  },
  {
    icon: Brain,
    title: 'Trading Psychology Engine',
    desc: 'Track mood, confidence, fear, greed, impulsive and revenge trades — then compare mindset directly against real P/L.',
  },
  {
    icon: AlertTriangle,
    title: 'Mistake Tracker & Score',
    desc: 'Tag FOMO, early exits, ignored stop losses, or overtrading to quantify their exact rupee cost and improvement score.',
  },
  {
    icon: Eye,
    title: 'Watchlist to Live Trade',
    desc: 'Plan entry, target, and stop loss with automatic R:R. Convert any ready setup into a real journal trade in one tap.',
  },
];

const HIGHLIGHTS = [
  'Daily, Weekly, Monthly & Yearly automated reports',
  'One-click PDF & CSV report exports',
  'Profit Factor, Expectancy, Max Drawdown & Recovery Factor',
  'Weekday, entry-hour, strategy & market-condition breakdowns',
  'Mobile app-style bottom navigation (installable on iOS & Android)',
  'Isolated multi-user workspaces with Google & mobile sign-in',
];

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#07080a] text-zinc-100">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#07080a]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <TrendingUp className="h-4 w-4 text-zinc-950 stroke-[2.5]" />
            </div>
            <span className="text-sm sm:text-base font-bold tracking-tight text-white">
              Trade Book
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#gemini-ai" className="hover:text-white transition-colors">
              Gemini AI
            </a>
            <a href="#reports" className="hover:text-white transition-colors">
              Reports
            </a>
            <a href="#about" className="hover:text-white transition-colors">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/login">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/login?mode=signup">
                Start Free <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 sm:pt-24 pb-16 sm:pb-24 px-4 sm:px-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #10b981 1px, transparent 1px), linear-gradient(to bottom, #10b981 1px, transparent 1px)',
            backgroundSize: '52px 52px',
          }}
        />
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[420px] w-[720px] rounded-full bg-emerald-500/12 blur-[130px]" />

        <div className="relative max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-[11px] sm:text-xs font-medium text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>What&apos;s New: Gemini AI Analyst + Live Market Quotes</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.1]">
            Turn every trade into your{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">
              unfair trading edge.
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-zinc-400 leading-relaxed">
            Replace messy physical notebooks with a private, modern fintech journal. Track every
            trade, calculate exact brokerage &amp; Net P/L, uncover costly mistakes, and get
            AI-powered insights built strictly from your real data.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button size="lg" className="w-full sm:w-auto px-7 h-11" asChild>
              <Link to="/login?mode=signup">
                Create Free Account <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="lg" className="w-full sm:w-auto px-7 h-11" asChild>
              <Link to="/login">Sign In with Google / Mobile</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-emerald-500/80" /> Private isolated workspaces
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-emerald-500/80" /> App-like mobile &amp; desktop UI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-emerald-500/80" /> Free to start — no card required
            </span>
          </div>

          {/* Stylized Product UI Preview */}
          <div className="mt-12 rounded-2xl border border-white/[0.09] bg-[#0c0f15]/95 p-3 sm:p-5 shadow-2xl shadow-black/60 text-left">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 mb-4">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
              </div>
              <span className="text-[10px] text-zinc-500 uppercase tracking-wider">
                Interface Preview (Illustrative Layout)
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {[
                { l: 'Net P/L', v: '+₹12,480', c: 'text-emerald-400' },
                { l: 'Win Rate', v: '66.7%', c: 'text-emerald-300' },
                { l: 'Profit Factor', v: '2.14', c: 'text-white' },
                { l: 'Avg R:R', v: '1 : 2.3', c: 'text-emerald-300' },
              ].map((k) => (
                <div
                  key={k.l}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3"
                >
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">{k.l}</div>
                  <div className={`text-base sm:text-lg font-bold num mt-0.5 ${k.c}`}>{k.v}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Stylized Equity Curve */}
              <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-zinc-200">Equity Curve</span>
                  <Badge variant="default">Live Calculated</Badge>
                </div>
                <svg viewBox="0 0 400 100" className="w-full h-24 sm:h-28 overflow-visible">
                  <defs>
                    <linearGradient id="lpGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 80 L45 72 L90 76 L140 58 L190 62 L240 42 L295 46 L350 24 L400 14 L400 100 L0 100 Z"
                    fill="url(#lpGrad)"
                  />
                  <path
                    d="M0 80 L45 72 L90 76 L140 58 L190 62 L240 42 L295 46 L350 24 L400 14"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {/* AI Coach Preview */}
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> Gemini AI
                  </span>
                  <Badge variant="default">Active</Badge>
                </div>
                <p className="text-[11px] text-zinc-200 leading-relaxed">
                  &ldquo;Your Breakout setups lead in net P/L. Cutting FOMO entries outside your
                  plan could reduce your drawdown significantly.&rdquo;
                </p>
                <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                  <ShieldCheck className="h-3 w-3 text-emerald-400" /> Verified stats · No trade signals
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features Grid */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="default" className="mb-3">Complete Trading Ecosystem</Badge>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Everything serious traders need in one terminal
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Built to replace spreadsheets and paper diaries with clean, fast, actionable workflows.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="surface-card-hover p-5 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <Icon className="h-5 w-5 text-emerald-400" />
                </div>
                <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Gemini AI Spotlight */}
      <section id="gemini-ai" className="border-y border-white/[0.06] bg-white/[0.015] py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <Badge variant="default">
              <Sparkles className="h-3 w-3" /> Powered by Gemini AI
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Ask your journal anything — and get honest, data-backed answers
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Every core metric is calculated deterministically by our backend first. Gemini AI
              then translates your real performance — plus live public market quotes — into crisp
              coaching and explanations.
            </p>
            <ul className="space-y-2.5 text-xs text-zinc-300 pt-1">
              {[
                'Answers strictly from your recorded trades — never fabricates data',
                'Live stock, index & crypto quotes (NIFTY 50, BankNifty, NSE/Global)',
                'Strict privacy: sends anonymized aggregate stats, never personal identifiers',
                'Automatic fallback to deterministic engine if offline or rate-limited',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            {[
              {
                q: 'Why am I losing money this month?',
                a: 'Highlights your average win vs average loss ratio, worst-performing instrument, brokerage drag, and highest-cost tagged mistake.',
              },
              {
                q: 'What is the current price of Reliance or NIFTY 50?',
                a: 'Fetches the latest public quote with day change %, day high/low, 52-week range, and timestamp right beside your answer.',
              },
              {
                q: 'Which strategy gives me the strongest edge?',
                a: 'Ranks every setup by Net P/L, win rate, and trade count so you know exactly what to scale and what to cut.',
              },
            ].map((item) => (
              <div
                key={item.q}
                className="rounded-xl border border-white/[0.08] bg-[#0f1116] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-300">Q: {item.q}</span>
                  <Badge variant="default" className="text-[9px]">Gemini AI</Badge>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Automated Reports & Analytics */}
      <section id="reports" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="surface-card p-6 space-y-4 order-2 lg:order-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FileText className="h-4 w-4 text-emerald-400" /> Automated Reports
              </div>
              <Badge variant="secondary">PDF &amp; CSV Export</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {['Daily Summary', 'Weekly Review', 'Monthly Audit', 'Yearly Report'].map((r) => (
                <div
                  key={r}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-3 flex items-center gap-2 text-zinc-200"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>{r}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Every report combines win rate, Net P/L, brokerage audit, best/worst trades, risk
              management score, and personalized feedback ready to download or share.
            </p>
          </div>

          <div className="space-y-4 order-1 lg:order-2">
            <Badge variant="default">Analytics &amp; Reporting</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Spot hidden habits before they drain your account
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Trade Book automatically scans your closed trades for overtrading, missing stop
              losses, repeated instrument losses, and sizing up after losses.
            </p>
            <div className="grid grid-cols-1 gap-2 pt-1">
              {HIGHLIGHTS.map((h) => (
                <div key={h} className="flex items-center gap-2 text-xs text-zinc-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>{h}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* About the Creator */}
      <section id="about" className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-[#0f1116] to-[#0f1116] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <Badge variant="default">About the Creator</Badge>
            <h2 className="text-xl sm:text-2xl font-bold text-white">Saif Salmani</h2>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
              Full-stack developer passionate about crafting fast, secure, and practical web
              products. I built <strong>Trade Book</strong> to replace clunky spreadsheets and paper
              trading notebooks with a sleek, privacy-first fintech terminal anyone can use on
              mobile or desktop.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 w-full sm:w-auto shrink-0">
            <a
              href="https://saifsalmani.me"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs px-4 py-2.5 transition-colors"
            >
              <Globe className="h-3.5 w-3.5" /> saifsalmani.me
            </a>
            <a
              href="mailto:saifsalmani224@gmail.com"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-100 font-medium text-xs px-4 py-2.5 transition-colors"
            >
              <Mail className="h-3.5 w-3.5 text-emerald-400" /> saifsalmani224@gmail.com
            </a>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h2 className="text-2xl sm:text-3xl font-bold text-white">
          Ready to journal like a pro?
        </h2>
        <p className="text-sm text-zinc-400">
          Create your private workspace in 30 seconds using Google or your mobile number.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button size="lg" asChild>
            <Link to="/login?mode=signup">
              Get Started Free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link to="/login">Sign In</Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.07] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <span className="font-semibold text-zinc-300">Trade Book</span>
            <span>·</span>
            <span>Built by <span className="text-emerald-400 font-medium">Saif Salmani</span></span>
          </div>
          <div className="flex items-center gap-5">
            <a
              href="https://saifsalmani.me"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200 transition-colors"
            >
              Portfolio
            </a>
            <a
              href="mailto:saifsalmani224@gmail.com"
              className="hover:text-zinc-200 transition-colors"
            >
              Contact
            </a>
            <Link to="/login" className="hover:text-zinc-200 transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
