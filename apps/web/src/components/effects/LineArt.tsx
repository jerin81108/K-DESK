import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

function useDrawOn(svgRef: React.RefObject<SVGSVGElement | null>) {
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || /jsdom/i.test(navigator.userAgent)) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const paths = svg.querySelectorAll<SVGGeometryElement>(
      'path, circle, rect, line, polyline, polygon'
    );

    const ctx = gsap.context(() => {
      paths.forEach((p) => {
        if (typeof p.getTotalLength !== 'function') return;
        const len = p.getTotalLength();
        gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      });

      gsap.to(paths, {
        strokeDashoffset: 0,
        duration: 1.0,
        stagger: 0.1,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: svg,
          start: 'top 88%',
          once: true,
        },
      });
    }, svg);

    return () => ctx.revert();
  }, [svgRef]);
}

export function PuzzleLineArt({ className = 'w-4 h-4' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 5a2.5 2.5 0 0 1 5 0h5v6a2.5 2.5 0 0 1 0 5v6h-6a2.5 2.5 0 0 0-5 0H5v-5a2.5 2.5 0 0 1 0-5V5h7Z" />
    </svg>
  );
}

export function DeveloperLineArt({ className = 'w-7 h-7' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="6" width="28" height="20" rx="4" />
      <path d="M13 13l-4 3 4 3" />
      <path d="M23 13l4 3-4 3" />
      <path d="M19 12l-2 8" />
      <path d="M12 30h12" />
    </svg>
  );
}

export function TeamsLineArt({ className = 'w-7 h-7' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="13" cy="12" r="4" />
      <circle cx="24" cy="14" r="3" />
      <path d="M5 27c0-4 3.5-7 8-7s8 3 8 7" />
      <path d="M22 20c3.2.4 6 2.8 6 6.5" />
    </svg>
  );
}

export function BuilderLineArt({ className = 'w-7 h-7' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 5l11 6v14l-11 6-11-6V11l11-6Z" />
      <path d="M7 11l11 6 11-6" />
      <path d="M18 17v14" />
    </svg>
  );
}

export function OrgLineArt({ className = 'w-7 h-7' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 4l11 4.5v8.5c0 7.2-4.7 12.6-11 15-6.3-2.4-11-7.8-11-15V8.5L18 4Z" />
      <path d="M13.5 18l3 3 6-6.5" />
    </svg>
  );
}

export function MonitorLineArt({ className = 'w-5 h-5' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="4" y="6" width="28" height="19" rx="3" />
      <line x1="18" y1="25" x2="18" y2="30" />
      <line x1="11" y1="30" x2="25" y2="30" />
      <path d="M10 13h16M10 18h10" />
    </svg>
  );
}

export function RocketLineArt({ className = 'w-8 h-8' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useDrawOn(ref);
  return (
    <svg ref={ref} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M24 5c6 6 9 14 9 23H15c0-9 3-17 9-23Z" />
      <circle cx="24" cy="18" r="3.5" />
      <path d="M15 23l-6 5v6l6-3" />
      <path d="M33 23l6 5v6l-6-3" />
      <path d="M19 33l5 9 5-9" />
    </svg>
  );
}
