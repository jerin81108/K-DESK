import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-xl border border-black/15 bg-white px-3.5 py-2 text-sm text-[#111111] placeholder:text-[#111111]/45 focus:border-[#4B4FBF] focus:outline-none',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';
