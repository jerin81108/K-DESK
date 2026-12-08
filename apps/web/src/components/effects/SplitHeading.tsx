import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { shaderState } from './ShaderBackdrop';

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

interface SplitHeadingProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  mode?: 'chars' | 'words';
  className?: string;
  scrub?: boolean;
  velocitySkew?: boolean;
  immediate?: boolean;
}

export function SplitHeading({
  text,
  as: Tag = 'h2',
  mode = 'words',
  className = '',
  scrub = false,
  velocitySkew = true,
  immediate = false,
}: SplitHeadingProps) {
  const containerRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || /jsdom/i.test(navigator.userAgent)) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const units = el.querySelectorAll('.split-unit');
    const ctx = gsap.context(() => {
      if (immediate) {
        gsap.fromTo(
          units,
          { yPercent: 115, opacity: 0, rotateX: -16 },
          {
            yPercent: 0,
            opacity: 1,
            rotateX: 0,
            duration: 0.72,
            stagger: mode === 'chars' ? 0.024 : 0.055,
            ease: 'power3.out',
          }
        );
      } else {
        gsap.fromTo(
          units,
          { yPercent: 115, opacity: 0, rotateX: -16 },
          {
            yPercent: 0,
            opacity: 1,
            rotateX: 0,
            duration: scrub ? undefined : 0.72,
            stagger: mode === 'chars' ? 0.024 : 0.055,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              end: scrub ? 'top 38%' : undefined,
              scrub: scrub ? 0.8 : false,
              once: !scrub,
            },
          }
        );
      }
    }, el);

    let rafId = 0;
    const skewTo = velocitySkew
      ? gsap.quickTo(el, 'skewY', { duration: 0.35, ease: 'power3.out' })
      : null;

    if (skewTo) {
      const updateSkew = () => {
        const clamped = gsap.utils.clamp(-4, 4, shaderState.velocity * 0.14);
        skewTo(clamped);
        rafId = requestAnimationFrame(updateSkew);
      };
      rafId = requestAnimationFrame(updateSkew);
    }

    return () => {
      ctx.revert();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [immediate, mode, scrub, text, velocitySkew]);

  const tokens = mode === 'chars' ? text.split('') : text.split(' ');

  return (
    <Tag ref={containerRef} className={`font-display ${className}`} aria-label={text}>
      {tokens.map((token, idx) => (
        <span key={idx} className="inline-block overflow-hidden align-bottom">
          <span className="split-unit inline-block will-change-transform">
            {token === ' ' ? '\u00A0' : token}
            {mode === 'words' && idx < tokens.length - 1 ? '\u00A0' : ''}
          </span>
        </span>
      ))}
    </Tag>
  );
}
