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
        'rounded-[20px] border p-6 backdrop-blur-sm transition-all duration-200 hover:shadow-md',
        variant === 'lavender'
          ? 'border-[#4B4FBF]/20 bg-[#DEDCF0]/65'
          : 'border-black/10 bg-white/90 shadow-sm',
        className
      )}
      {...props}
    />
  );
}
