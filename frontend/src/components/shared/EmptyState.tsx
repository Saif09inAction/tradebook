import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="surface-card flex flex-col items-center justify-center text-center py-12 px-6">
    <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-4">
      <Icon className="h-6 w-6 text-emerald-400" />
    </div>
    <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
    <p className="text-xs text-zinc-400 mt-1.5 max-w-md leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <Button onClick={onAction} className="mt-5" size="sm">
        {actionLabel}
      </Button>
    )}
  </div>
);
