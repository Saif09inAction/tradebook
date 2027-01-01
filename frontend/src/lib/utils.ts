import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear } from 'date-fns';
import type { CurrencyCode } from '@tradebook/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
};

export function formatCurrency(
  value: number | null | undefined,
  currency: CurrencyCode = 'INR',
  options?: { signed?: boolean; compact?: boolean },
): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const sym = SYMBOLS[currency] ?? '₹';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const abs = Math.abs(num);

  let formatted: string;
  if (options?.compact && abs >= 100000 && currency === 'INR') {
    formatted = `${(abs / 100000).toFixed(2)}L`;
  } else if (options?.compact && abs >= 1000) {
    formatted = `${(abs / 1000).toFixed(1)}K`;
  } else {
    formatted = abs.toLocaleString(locale, {
      minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  if (num < -0.004) return `-${sym}${formatted}`;
  if (options?.signed && num > 0.004) return `+${sym}${formatted}`;
  return `${sym}${formatted}`;
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '—';
  try {
    const [y, m, d] = isoDate.split('-').map(Number);
    return format(new Date(y, m - 1, d), 'dd MMM yyyy');
  } catch {
    return isoDate;
  }
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export type DatePreset =
  | 'all'
  | 'today'
  | 'week'
  | 'month'
  | 'last_month'
  | 'year'
  | 'custom';

export function resolveDateRange(
  preset: DatePreset,
  customFrom?: string,
  customTo?: string,
): { from?: string; to?: string } {
  const now = new Date();
  switch (preset) {
    case 'today': {
      const t = format(now, 'yyyy-MM-dd');
      return { from: t, to: t };
    }
    case 'week':
      return {
        from: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        to: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      };
    case 'month':
      return {
        from: format(startOfMonth(now), 'yyyy-MM-dd'),
        to: format(endOfMonth(now), 'yyyy-MM-dd'),
      };
    case 'last_month': {
      const prev = subMonths(now, 1);
      return {
        from: format(startOfMonth(prev), 'yyyy-MM-dd'),
        to: format(endOfMonth(prev), 'yyyy-MM-dd'),
      };
    }
    case 'year':
      return {
        from: format(startOfYear(now), 'yyyy-MM-dd'),
        to: format(endOfYear(now), 'yyyy-MM-dd'),
      };
    case 'custom':
      return { from: customFrom || undefined, to: customTo || undefined };
    case 'all':
    default:
      return {};
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
