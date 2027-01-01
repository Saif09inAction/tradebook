import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'profit' | 'loss' | 'accent' | 'warning';
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'default',
  className,
}) => {
  const valueClass =
    tone === 'profit'
      ? 'text-emerald-400'
      : tone === 'loss'
        ? 'text-red-400'
        : tone === 'accent'
          ? 'text-emerald-300'
          : tone === 'warning'
            ? 'text-amber-300'
            : 'text-zinc-100';

  const iconBg =
    tone === 'profit'
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
      : tone === 'loss'
        ? 'bg-red-500/10 text-red-400 border-red-500/20'
        : tone === 'warning'
          ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
          : 'bg-white/[0.04] text-zinc-400 border-white/[0.07]';

  return (
    <div
      className={cn(
        'surface-card-hover p-4 flex flex-col justify-between gap-2 min-w-0',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 truncate">
          {label}
        </span>
        {Icon && (
          <div className={cn('h-7 w-7 rounded-lg border flex items-center justify-center shrink-0', iconBg)}>
            <Icon className="h-3.5 w-3.5" />
          </div>
        )}
      </div>
      <div>
        <div className={cn('text-xl font-semibold tracking-tight num truncate', valueClass)}>
          {value}
        </div>
        {sublabel && <p className="text-[11px] text-zinc-500 mt-0.5 truncate">{sublabel}</p>}
      </div>
    </div>
  );
};
