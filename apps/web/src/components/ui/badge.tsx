import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export function Badge({
  className,
  variant = 'default',
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'indigo' | 'stable' | 'beta' | 'planned' | 'warn';
}) {
  const styles = {
    default: 'bg-[#DEDCF0] text-[#2E2F8F]',
    indigo: 'bg-[#4B4FBF] text-white',
    stable: 'bg-emerald-100 text-emerald-900 border border-emerald-200',
    beta: 'bg-amber-100 text-amber-900 border border-amber-200',
    planned: 'bg-slate-100 text-slate-700 border border-slate-200',
    warn: 'bg-[#FFF3B0] text-[#111111] border border-amber-300',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
