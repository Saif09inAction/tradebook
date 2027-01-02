export interface LiveQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number | null;
  change: number | null;
  changePct: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  marketTime: string | null;
}

export interface MarketContext {
  fetchedAt: string;
  quotes: LiveQuote[];
  news: Array<{ title: string; publisher: string; publishedAt: string }>;
}

const KNOWN_ALIASES: Record<string, string> = {
  nifty: '^NSEI',
  nifty50: '^NSEI',
  'nifty 50': '^NSEI',
  banknifty: '^NSEBANK',
  'bank nifty': '^NSEBANK',
  niftybank: '^NSEBANK',
  sensex: '^BSESN',
  finnifty: 'NIFTY_FIN_SERVICE.NS',
  'india vix': '^INDIAVIX',
  vix: '^INDIAVIX',
  jio: 'JIOFIN.NS',
  'jio financial': 'JIOFIN.NS',
  reliance: 'RELIANCE.NS',
  ril: 'RELIANCE.NS',
  hdfc: 'HDFCBANK.NS',
  hdfcbank: 'HDFCBANK.NS',
  icici: 'ICICIBANK.NS',
  sbi: 'SBIN.NS',
  infosys: 'INFY.NS',
  infy: 'INFY.NS',
  tcs: 'TCS.NS',
  wipro: 'WIPRO.NS',
  itc: 'ITC.NS',
  'tata motors': 'TATAMOTORS.NS',
  tatamotors: 'TATAMOTORS.NS',
  'tata steel': 'TATASTEEL.NS',
  airtel: 'BHARTIARTL.NS',
  zomato: 'ZOMATO.NS',
  paytm: 'PAYTM.NS',
  adani: 'ADANIENT.NS',
  bitcoin: 'BTC-USD',
  btc: 'BTC-USD',
  ethereum: 'ETH-USD',
  eth: 'ETH-USD',
  gold: 'GC=F',
  silver: 'SI=F',
  crude: 'CL=F',
};

const STOP_WORDS = new Set([
  'tell', 'me', 'about', 'what', 'is', 'the', 'of', 'in', 'for', 'and', 'or', 'how',
  'why', 'am', 'i', 'my', 'share', 'shares', 'stock', 'stocks', 'price', 'today',
  'now', 'live', 'current', 'latest', 'market', 'news', 'update', 'analysis', 'can',
  'should', 'buy', 'sell', 'losing', 'money', 'best', 'strategy', 'mistake', 'win',
  'rate', 'month', 'last', 'week', 'day', 'days', 'profit', 'loss', 'brokerage',
  'overtrading', 'improving', 'compared', 'with', 'which', 'instrument', 'highest',
  'biggest', 'give', 'please', 'check', 'show', 'value', 'level', 'trading',
  'trade', 'trades', 'performance', 'summary', 'help', 'explain', 'does', 'are',
  'right', 'good', 'bad', 'time', 'to', 'on', 'at', 'a', 'an', 'this', 'that',
  'was', 'were', 'been', 'will', 'would', 'could', 'info', 'details', 'report',
]);

const fetchWithTimeout = async (url: string, timeoutMs = 4500): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ZahidTradeBook/1.0)',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }
};

export const fetchYahooQuote = async (symbol: string): Promise<LiveQuote | null> => {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            symbol?: string;
            shortName?: string;
            longName?: string;
            exchangeName?: string;
            fullExchangeName?: string;
            currency?: string;
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            fiftyTwoWeekHigh?: number;
            fiftyTwoWeekLow?: number;
            regularMarketVolume?: number;
            regularMarketTime?: number;
          };
        }>;
      };
    };
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta || typeof meta.regularMarketPrice !== 'number') return null;

    const price = meta.regularMarketPrice;
    const prev = meta.previousClose ?? meta.chartPreviousClose ?? null;
    const change = prev !== null ? Math.round((price - prev) * 100) / 100 : null;
    const changePct =
      prev !== null && prev > 0 ? Math.round(((price - prev) / prev) * 10000) / 100 : null;

    return {
      symbol: meta.symbol || symbol,
      name: meta.shortName || meta.longName || symbol,
      exchange: meta.fullExchangeName || meta.exchangeName || '',
      currency: meta.currency || 'INR',
      price,
      previousClose: prev,
      change,
      changePct,
      dayHigh: meta.regularMarketDayHigh ?? null,
      dayLow: meta.regularMarketDayLow ?? null,
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow ?? null,
      volume: meta.regularMarketVolume ?? null,
      marketTime: meta.regularMarketTime
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : null,
    };
  } catch {
    return null;
  }
};

const searchYahooSymbols = async (
  query: string,
): Promise<{ symbols: string[]; news: MarketContext['news'] }> => {
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=4&newsCount=3`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return { symbols: [], news: [] };
    const json = (await res.json()) as {
      quotes?: Array<{ symbol?: string; exchange?: string; quoteType?: string }>;
      news?: Array<{ title?: string; publisher?: string; providerPublishTime?: number }>;
    };

    // Prioritize Indian NSE/BSE stocks when available
    const ranked = (json.quotes ?? [])
      .filter((q) => q.symbol && ['EQUITY', 'INDEX', 'ETF', 'CRYPTOCURRENCY', 'FUTURE'].includes(q.quoteType ?? ''))
      .sort((a, b) => {
        const score = (ex?: string) => (ex === 'NSI' ? 3 : ex === 'BSE' ? 2 : 1);
        return score(b.exchange) - score(a.exchange);
      })
      .map((q) => q.symbol!)
      .slice(0, 2);

    const news = (json.news ?? [])
      .filter((n) => n.title)
      .slice(0, 3)
      .map((n) => ({
        title: n.title!,
        publisher: n.publisher || 'Market News',
        publishedAt: n.providerPublishTime
          ? new Date(n.providerPublishTime * 1000).toISOString()
          : '',
      }));

    return { symbols: ranked, news };
  } catch {
    return { symbols: [], news: [] };
  }
};

/**
 * Checks whether a user question mentions stocks/indices/crypto or asks for market info,
 * and fetches free live quotes from Yahoo Finance (no API key required).
 */
export const fetchLiveMarketContextForQuestion = async (
  question: string,
): Promise<MarketContext | null> => {
  const lower = question.toLowerCase();

  // Skip market lookup for purely personal journal stat questions
  const personalOnly =
    /\b(my|am i|win rate|brokerage|overtrading|mistake|losing money|last month|most profitable)\b/.test(lower) &&
    !/\b(price|share|stock|nifty|banknifty|sensex|jio|reliance|hdfc|tcs|infy|news|live|today)\b/.test(lower);
  if (personalOnly) return null;

  const symbols = new Set<string>();
  const collectedNews: MarketContext['news'] = [];

  // 1. Direct alias matching (fastest and most accurate for Indian markets)
  for (const [alias, sym] of Object.entries(KNOWN_ALIASES)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
      symbols.add(sym);
    }
  }

  // 2. Fallback dynamic Yahoo Finance search for any other company/ticker mentioned
  if (symbols.size === 0) {
    const cleanedTokens = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

    const query = cleanedTokens.slice(0, 3).join(' ');
    if (query.length >= 2) {
      const found = await searchYahooSymbols(query);
      for (const s of found.symbols) symbols.add(s);
      collectedNews.push(...found.news);
    }
  }

  // If user asked generally about "market" / "live" / "today" with no specific stock, show Nifty + BankNifty + Sensex
  if (symbols.size === 0 && /\b(market|index|indices|live|today|nifty|sensex)\b/.test(lower)) {
    symbols.add('^NSEI');
    symbols.add('^NSEBANK');
    symbols.add('^BSESN');
  }

  if (symbols.size === 0) return null;

  const targetSymbols = Array.from(symbols).slice(0, 4);
  const results = await Promise.all(targetSymbols.map((s) => fetchYahooQuote(s)));
  const quotes = results.filter((q): q is LiveQuote => q !== null);

  if (quotes.length === 0 && collectedNews.length === 0) return null;

  return {
    fetchedAt: new Date().toISOString(),
    quotes,
    news: collectedNews,
  };
};
