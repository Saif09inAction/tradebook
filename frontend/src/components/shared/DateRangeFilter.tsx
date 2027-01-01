import React from 'react';
import { CalendarDays } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn, type DatePreset } from '@/lib/utils';

interface DateRangeFilterProps {
  preset: DatePreset;
  onPresetChange: (preset: DatePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomChange: (from: string, to: string) => void;
}

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'year', label: 'This Year' },
  { id: 'custom', label: 'Custom' },
];

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomChange,
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0d1016] p-1 overflow-x-auto max-w-full">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPresetChange(p.id)}
          className={cn(
            'px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-all',
            preset === p.id
              ? 'bg-emerald-500 text-zinc-950 font-semibold shadow-sm'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05]',
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
    {preset === 'custom' && (
      <div className="flex items-center gap-2">
        <CalendarDays className="h-3.5 w-3.5 text-zinc-400 hidden sm:block" />
        <Input
          type="date"
          value={customFrom}
          onChange={(e) => onCustomChange(e.target.value, customTo)}
          className="h-8 w-[140px] text-xs"
        />
        <span className="text-xs text-zinc-500">to</span>
        <Input
          type="date"
          value={customTo}
          onChange={(e) => onCustomChange(customFrom, e.target.value)}
          className="h-8 w-[140px] text-xs"
        />
      </div>
    )}
  </div>
);
