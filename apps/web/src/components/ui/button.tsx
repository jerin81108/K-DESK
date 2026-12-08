import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants = {
      primary: 'bg-[#4B4FBF] text-white hover:bg-[#2E2F8F] shadow-sm',
      secondary: 'bg-[#DEDCF0] text-[#111111] hover:bg-[#CECBE8]',
      outline: 'border border-black/15 bg-white/90 text-[#111111] hover:border-[#4B4FBF]',
      ghost: 'text-[#111111]/75 hover:bg-[#DEDCF0]/50 hover:text-[#111111]',
    };
    const sizes = {
      sm: 'h-8 px-3 text-xs',
      md: 'h-10 px-4 text-sm',
      lg: 'h-11 px-6 text-sm',
    };

    const MotionBtn = motion.button as typeof motion.button;

    return (
      <MotionBtn
        ref={ref}
        type={type}
        whileHover={{ scale: 1.025 }}
        whileTap={{ scale: 0.965 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
          variants[variant],
          sizes[size],
          className
        )}
        {...(props as Record<string, unknown>)}
      />
    );
  }
);
Button.displayName = 'Button';
