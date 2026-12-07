import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export function Card({
  className,
  variant = 'default',
  ...props
}: HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'lavender' }) {
  return (
    <div
      className={cn(
        'rounded-[20px] border p-6 transition-shadow',
        variant === 'lavender'
          ? 'border-[#4B4FBF]/20 bg-[#DEDCF0]/60'
          : 'border-black/10 bg-white shadow-sm',
        className
      )}
      {...props}
    />
  );
}
