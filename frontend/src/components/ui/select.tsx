import * as React from 'react';
import { cn } from '@/lib/utils';

export const SelectNative = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-white/10 bg-[#0b0d12] px-3 py-1.5 text-sm text-zinc-100 transition-colors focus-visible:outline-none focus-visible:border-emerald-500/60 focus-visible:ring-1 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
SelectNative.displayName = 'SelectNative';
