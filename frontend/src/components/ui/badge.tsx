import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25',
        destructive: 'bg-red-500/15 text-red-400 border border-red-500/25',
        warning: 'bg-amber-500/15 text-amber-300 border border-amber-500/25',
        info: 'bg-sky-500/15 text-sky-300 border border-sky-500/25',
        secondary: 'bg-white/[0.06] text-zinc-300 border border-white/[0.08]',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge: React.FC<BadgeProps> = ({ className, variant, ...props }) => (
  <span className={cn(badgeVariants({ variant }), className)} {...props} />
);
