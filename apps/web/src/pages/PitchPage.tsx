import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { shaderState } from '../components/effects/ShaderBackdrop';
import { PitchWebGLScene } from '../components/effects/PitchWebGLScene';
import { Preloader } from '../components/effects/Preloader';
import { SplitHeading } from '../components/effects/SplitHeading';
import { MagneticButton } from '../components/effects/MagneticButton';
import { TiltSpotlightCard } from '../components/effects/TiltSpotlightCard';
import {
  BuilderLineArt,
  DeveloperLineArt,
  MonitorLineArt,
  OrgLineArt,
  PuzzleLineArt,
  RocketLineArt,
  TeamsLineArt,
} from '../components/effects/LineArt';
import { Badge } from '../components/ui/badge';

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

const PROBLEM_CARDS = [
  {
    title: 'Fragmented Formats',
    desc: 'Every AI platform has its own config schema, directory, and capability model.',
    tag: 'JSON / YAML / TOML / MD',
  },
  {
    title: 'Constant Rewrites',
    desc: 'Developers rewrite and maintain the same capabilities for each platform manually.',
    tag: 'Manual Drift',
  },
  {
    title: 'No Reuse',
    desc: 'Agents cannot be reused directly. Skills are hard to discover across teams.',
    tag: 'Siloed Skills',
  },
  {
    title: 'Governance Gaps',
    desc: 'Permissions, dependencies, and policies drift inconsistently across platforms.',
    tag: 'Policy Risk',
  },
];

const SOLUTION_STEPS = [
  { step: '01', title: 'Define', desc: 'Create UA-format portable definition' },
  { step: '02', title: 'Convert', desc: 'Translate to 45+ target platforms' },
  { step: '03', title: 'Verify', desc: 'Doctor and trust checks ensure integrity' },
  { step: '04', title: 'Discover', desc: 'Expose via versioned catalog' },
];

const AUDIENCE_CARDS = [
  { title: 'Individual Developers', desc: 'Write once, deploy to any platform.', Icon: DeveloperLineArt },
  { title: 'Dev Teams', desc: 'Consistent configs, shared skills, no drift.', Icon: TeamsLineArt },
  { title: 'AI-Tool Builders', desc: 'Reusable integrations across ecosystems.', Icon: BuilderLineArt },
  { title: 'Organisations', desc: 'Governance, access controls, controlled deployment.', Icon: OrgLineArt },
];

const PIPELINE_STAGES = [
  { step: '01', name: 'Ingest', detail: 'Accepts UA manifest or native agent config with strict schema limits.' },
  { step: '02', name: 'Compatibility', detail: 'Validates schema, dependency refs, cycles & target capability matrix.' },
  { step: '03', name: 'Policy check', detail: 'Runs Doctor trust & sandbox boundary rules before publishing.' },
  { step: '04', name: 'Convert', detail: 'Compiles clean adapters with lossy warnings across target platforms.' },
  { step: '05', name: 'Publish', detail: 'Versions & indexes immutable bundles with SHA-256 into the catalog.' },
];

const SAFEGUARDS = [
  'Path sandboxing & symlink-escape prevention',
  'Input validation & YAML-safe parsing',
  'Upload limits & dry-run execution',
];

const STACK = ['Supabase', 'PostgreSQL', 'Railway', 'Lovable', 'GitHub', 'OpenCode', 'Antigravity'];

const ROADMAP = [
  {
    num: '1',
    phase: 'Now',
    items: 'Universal format · 45+ converters roadmap · Doctor/Trust · Versioned catalog · Controlled runtime',
  },
  {
    num: '2',
    phase: 'Next',
    items: 'Broader adapters · Automated compatibility tests · Richer governance & team controls',
  },
  {
    num: '3',
    phase: 'Later',
    items: 'Catalog curation & provenance · Runtime observability · Safer delegation',
  },
];

const MORE_TIME = [
  {
    id: 'ai',
    badge: 'Intelligence',
    title: 'AI-Powered Intelligence',
    desc: 'Implement AI for intelligent skill recommendations, automated compatibility testing, and proactive issue detection within the catalog.',
  },
  {
    id: 'eco',
    badge: 'Community',
    title: 'Ecosystem Expansion',
    desc: 'Expand platform adapters to cover emerging AI tools and foster a vibrant community for open-source contributions and shared skill development.',
  },
  {
    id: 'gov',
    badge: 'Enterprise',
    title: 'Robust Governance',
    desc: 'Introduce advanced analytics, comprehensive audit trails, and granular compliance tools to meet enterprise-level security and regulatory needs.',
  },
  {
    id: 'ux',
    badge: 'Developer UX',
    title: 'Seamless Workflow',
    desc: 'Enhance IDE integrations with real-time feedback, collaborative editing features, and streamlined publishing directly from development environments.',
  },
];

export function PitchPage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const roadPathRef = useRef<SVGPathElement>(null);
  const orbRef = useRef<SVGCircleElement>(null);
  const problemCardsRef = useRef<(HTMLDivElement | null)[]>([]);

  const [preloaderKey, setPreloaderKey] = useState(0);
  const [preloaderDone, setPreloaderDone] = useState(false);
  const [activeMilestone, setActiveMilestone] = useState(0);
  const [activeStage, setActiveStage] = useState(0);
  const [checkedCount, setCheckedCount] = useState(0);
  const [litRoadmap, setLitRoadmap] = useState(0);
  const [expandedMore, setExpandedMore] = useState<string | null>('ai');

  useEffect(() => {
    shaderState.isPitchRoute = true;
    return () => {
      shaderState.isPitchRoute = false;
      shaderState.heroProgress = 0;
      shaderState.problemProgress = 0;
      shaderState.solutionProgress = 0;
      shaderState.techProgress = 0;
      shaderState.marketProgress = 0;
      shaderState.roadmapProgress = 0;
      shaderState.footerProgress = 0;
    };
  }, []);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || /jsdom/i.test(navigator.userAgent)) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setCheckedCount(SAFEGUARDS.length);
      setLitRoadmap(2);
      return;
    }

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      // Clip-path section wipes
      gsap.utils.toArray<HTMLElement>('.pitch-wipe').forEach((sec) => {
        gsap.fromTo(
          sec,
          { clipPath: 'inset(4% 1.5% 0% 1.5% round 20px)' },
          {
            clipPath: 'inset(0% 0% 0% 0% round 0px)',
            ease: 'power2.out',
            scrollTrigger: {
              trigger: sec,
              start: 'top 92%',
              end: 'top 55%',
              scrub: true,
            },
          }
        );
      });

      // 1. Hero scroll progress -> snaps 3D puzzle pieces
      ScrollTrigger.create({
        trigger: '#pitch-hero',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (self) => {
          shaderState.heroProgress = self.progress;
        },
      });

      // 2. Problem pinned section + 4-card fly-in
      const origins = [
        { x: -160, y: -120, rot: -7 },
        { x: 160, y: -120, rot: 7 },
        { x: -160, y: 120, rot: 6 },
        { x: 160, y: 120, rot: -6 },
      ];

      mm.add('(min-width: 1024px)', () => {
        const probTl = gsap.timeline({
          scrollTrigger: {
            trigger: '#pitch-problem',
            start: 'top top',
            end: '+=150%',
            pin: true,
            scrub: 0.9,
            onUpdate: (self) => {
              shaderState.problemProgress = self.progress;
            },
            onLeave: () => { shaderState.problemProgress = 0; },
            onLeaveBack: () => { shaderState.problemProgress = 0; },
          },
        });
        problemCardsRef.current.forEach((card, i) => {
          if (!card) return;
          const o = origins[i] ?? { x: 0, y: 80, rot: 0 };
          probTl.fromTo(
            card,
            { x: o.x, y: o.y, opacity: 0, rotate: o.rot, scale: 0.9 },
            { x: 0, y: 0, opacity: 1, rotate: 0, scale: 1, duration: 0.45, ease: 'power3.out' },
            i * 0.14
          );
        });
      });

      mm.add('(max-width: 1023px)', () => {
        ScrollTrigger.create({
          trigger: '#pitch-problem',
          start: 'top 80%',
          end: 'bottom 20%',
          scrub: true,
          onUpdate: (self) => { shaderState.problemProgress = self.progress; },
          onLeave: () => { shaderState.problemProgress = 0; },
          onLeaveBack: () => { shaderState.problemProgress = 0; },
        });
      });

      // 3. Solution winding SVG road + orb + 3D monitor progress
      const road = roadPathRef.current;
      const orb = orbRef.current;
      if (road && orb && typeof road.getTotalLength === 'function') {
        const len = road.getTotalLength();
        gsap.set(road, { strokeDasharray: len, strokeDashoffset: len });
        ScrollTrigger.create({
          trigger: '#pitch-solution',
          start: 'top 72%',
          end: 'bottom 25%',
          scrub: true,
          onUpdate: (self) => {
            const p = self.progress;
            shaderState.solutionProgress = p;
            road.style.strokeDashoffset = `${len * (1 - p)}`;
            const pt = road.getPointAtLength(Math.min(len, Math.max(0, p * len)));
            orb.setAttribute('cx', `${pt.x}`);
            orb.setAttribute('cy', `${pt.y}`);
            setActiveMilestone(Math.min(3, Math.floor(p * 4)));
          },
          onLeave: () => { shaderState.solutionProgress = 0; },
          onLeaveBack: () => { shaderState.solutionProgress = 0; },
        });
      }

      // 5. Tech instanced packets + safeguards checklist
      ScrollTrigger.create({
        trigger: '#pitch-tech',
        start: 'top 75%',
        end: 'bottom 25%',
        scrub: true,
        onUpdate: (self) => {
          shaderState.techProgress = self.progress;
          setCheckedCount(Math.min(SAFEGUARDS.length, Math.floor(self.progress * 4.2)));
        },
        onLeave: () => { shaderState.techProgress = 0; },
        onLeaveBack: () => { shaderState.techProgress = 0; },
      });

      // 6. Market extruded 3D donut
      ScrollTrigger.create({
        trigger: '#pitch-market',
        start: 'top 76%',
        end: 'bottom 25%',
        scrub: true,
        onUpdate: (self) => {
          shaderState.marketProgress = self.progress;
        },
        onLeave: () => { shaderState.marketProgress = 0; },
        onLeaveBack: () => { shaderState.marketProgress = 0; },
      });

      // 7. Roadmap 3D rocket + exhaust + velocity shake
      ScrollTrigger.create({
        trigger: '#pitch-roadmap',
        start: 'top 72%',
        end: 'bottom 25%',
        scrub: true,
        onUpdate: (self) => {
          shaderState.roadmapProgress = self.progress;
          setLitRoadmap(Math.min(2, Math.floor(self.progress * 3.1)));
        },
        onLeave: () => { shaderState.roadmapProgress = 0; },
        onLeaveBack: () => { shaderState.roadmapProgress = 0; },
      });

      // Footer intensified shader
      ScrollTrigger.create({
        trigger: '#pitch-footer',
        start: 'top 90%',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          shaderState.footerProgress = self.progress;
        },
        onLeaveBack: () => { shaderState.footerProgress = 0; },
      });
    }, el);

    return () => {
      mm.revert();
      ctx.revert();
    };
  }, []);

  return (
    <div ref={rootRef} className="relative z-10">
      {!preloaderDone && (
        <Preloader key={preloaderKey} onComplete={() => setPreloaderDone(true)} />
      )}

      <PitchWebGLScene />

      {/* 1. HERO */}
      <section id="pitch-hero" className="relative z-10 flex min-h-screen items-center py-20">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#4B4FBF]/25 bg-[#DEDCF0]/80 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2E2F8F]">
                <PuzzleLineArt className="h-3.5 w-3.5" />
                HACKATHON PITCH
              </span>
              <button
                type="button"
                onClick={() => {
                  setPreloaderDone(false);
                  setPreloaderKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/75 px-3 py-1 text-[11px] font-semibold text-[#111111]/70 hover:border-[#4B4FBF]"
              >
                <RotateCcw className="h-3 w-3" />
                Replay Intro
              </button>
            </div>

            <SplitHeading
              as="h1"
              mode="chars"
              immediate
              text="KDesk-Catalog"
              className="text-5xl font-bold leading-[0.98] tracking-tight text-[#111111] sm:text-7xl lg:text-[5.5rem]"
            />

            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#111111]/75 sm:text-2xl">
              A universal trust and compatibility layer for AI coding agents and skills.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-5">
              <MagneticButton
                onClick={() => navigate('/catalog')}
                className="inline-flex items-center gap-3 rounded-full bg-[#111111] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4B4FBF]"
              >
                Try the Catalog
              </MagneticButton>
              <a
                href="#pitch-problem"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#2E2F8F] underline-offset-4 hover:underline"
              >
                <span>Scroll to assemble</span>
                <ArrowDown className="h-4 w-4 animate-bounce" />
              </a>
            </div>
          </div>

          <div
            data-cursor="drag"
            className="flex min-h-[340px] flex-col justify-between rounded-[20px] border border-[#4B4FBF]/20 bg-white/30 p-6 backdrop-blur-sm lg:col-span-5 lg:min-h-[430px]"
          >
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.16em] text-[#2E2F8F]">
              <span>UA Puzzle Assembly</span>
              <span className="rounded-full bg-[#DEDCF0]/80 px-2.5 py-0.5 text-[#111111]">
                Interactive 3D
              </span>
            </div>
            <div className="my-auto text-center">
              <p className="text-xs font-medium text-[#111111]/55">
                Scroll to snap mismatched agent configs into one portable unit
              </p>
            </div>
            <div className="flex items-center justify-between text-xs font-medium text-[#111111]/60">
              <span>Move pointer for parallax</span>
              <span>4 / 4 Modules</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. THE PROBLEM (Pinned + Glitch shader config blocks behind) */}
      <section
        id="pitch-problem"
        data-cursor="view"
        className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center bg-[#14143A]/85 py-24 text-[#FAFAFC] backdrop-blur-[2px]"
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12 max-w-3xl">
            <Badge variant="default">02 · The Problem</Badge>
            <SplitHeading
              text="Fragmented AI tooling breaks reuse and trust."
              className="mt-4 text-3xl font-bold leading-tight text-[#FAFAFC] sm:text-5xl"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {PROBLEM_CARDS.map((card, idx) => (
              <div
                key={card.title}
                ref={(el) => {
                  problemCardsRef.current[idx] = el;
                }}
                className="rounded-[20px] border border-[#DEDCF0]/20 bg-[#1B1C4B]/80 p-7 backdrop-blur-md"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#FFF3B0]">0{idx + 1}</span>
                  <span className="rounded-full border border-[#DEDCF0]/20 bg-[#2E2F8F]/60 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#DEDCF0]">
                    {card.tag}
                  </span>
                </div>
                <h3 className="font-display text-2xl font-bold">{card.title}</h3>
                <p className="mt-3 text-base leading-relaxed text-[#DEDCF0]/85">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. THE SOLUTION (Winding SVG Road + Orb + 3D Monitor + Sparkles) */}
      <section id="pitch-solution" className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center py-28">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-14 max-w-3xl">
            <Badge>03 · The Solution</Badge>
            <SplitHeading
              text="One definition. Portable, verified, and reusable everywhere."
              className="mt-4 text-3xl font-bold leading-tight text-[#111111] sm:text-5xl"
            />
          </div>

          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="relative lg:col-span-7">
              <svg viewBox="0 0 800 180" fill="none" className="mb-6 hidden w-full overflow-visible sm:block" aria-hidden="true">
                <path
                  d="M 30 95 C 160 15, 270 165, 400 90 C 530 15, 640 165, 770 85"
                  stroke="#2E2F8F"
                  strokeOpacity="0.14"
                  strokeWidth="5"
                  strokeDasharray="8 10"
                />
                <path
                  ref={roadPathRef}
                  d="M 30 95 C 160 15, 270 165, 400 90 C 530 15, 640 165, 770 85"
                  stroke="#4B4FBF"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle ref={orbRef} cx="30" cy="95" r="11" fill="#FFF3B0" stroke="#4B4FBF" strokeWidth="4" />
              </svg>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {SOLUTION_STEPS.map((m, idx) => (
                  <motion.div
                    key={m.step}
                    animate={{ scale: idx === activeMilestone ? 1.03 : 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    className={`rounded-[20px] border p-5 transition-colors ${
                      idx === activeMilestone
                        ? 'border-[#4B4FBF] bg-white shadow-md'
                        : 'border-black/10 bg-white/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#4B4FBF]">{m.step}</span>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-bold">{m.title}</h3>
                    <p className="mt-1 text-sm text-[#111111]/75">{m.desc}</p>
                  </motion.div>
                ))}
              </div>
            </div>

            <div
              data-cursor="view"
              className="flex min-h-[320px] flex-col justify-between rounded-[20px] border border-[#4B4FBF]/20 bg-white/35 p-6 backdrop-blur-sm lg:col-span-5 lg:min-h-[420px]"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#2E2F8F]">
                  <MonitorLineArt className="h-5 w-5" />
                  Live UA Runtime Preview
                </span>
                <Badge variant="indigo">Step {SOLUTION_STEPS[activeMilestone]?.step}</Badge>
              </div>
              <div className="my-auto text-center">
                <p className="text-xs font-medium text-[#111111]/55">
                  3D monitor cycles steps with additive sparkle particles on scroll
                </p>
              </div>
              <div className="flex items-center justify-between text-xs font-medium text-[#111111]/65">
                <span>Current: {SOLUTION_STEPS[activeMilestone]?.title}</span>
                <span>45+ Targets Goal</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. WHO IT'S FOR (3D Tilt + Spotlight + Stroke-dashoffset LineArt) */}
      <section className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Badge>04 · Who It&apos;s For</Badge>
          <SplitHeading
            text="Built for every layer of modern AI engineering."
            className="mt-4 text-3xl font-bold leading-tight text-[#111111] sm:text-5xl"
          />

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            {AUDIENCE_CARDS.map((card, idx) => {
              const Icon = card.Icon;
              return (
                <TiltSpotlightCard key={card.title} className="p-8">
                  <div className="flex items-start justify-between">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DEDCF0] text-[#111111]">
                      <Icon className="h-8 w-8" />
                    </div>
                    <span className="font-mono text-xs font-bold text-[#4B4FBF]">0{idx + 1}</span>
                  </div>
                  <h3 className="mt-6 font-display text-2xl font-bold">{card.title}</h3>
                  <p className="mt-2.5 text-base text-[#111111]/75">{card.desc}</p>
                </TiltSpotlightCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. TECHNICAL APPROACH (5-stage Chevron + Instanced Packets + Shield + Magnetic Stack) */}
      <section id="pitch-tech" className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Badge>05 · Technical Approach</Badge>
          <SplitHeading
            text="A deterministic, security-hardened conversion pipeline."
            className="mt-4 text-3xl font-bold leading-tight text-[#111111] sm:text-5xl"
          />

          <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-5">
            {PIPELINE_STAGES.map((st, idx) => (
              <button
                key={st.step}
                type="button"
                onClick={() => setActiveStage(idx)}
                className={`rounded-[20px] border p-5 text-left transition-colors ${
                  activeStage === idx
                    ? 'border-[#4B4FBF] bg-[#4B4FBF] text-white'
                    : 'border-black/10 bg-white/85 text-[#111111]'
                }`}
              >
                <div className="font-mono text-xs font-bold">{st.step}</div>
                <div className="mt-3 font-display text-xl font-bold">{st.name}</div>
              </button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-[20px] border border-black/10 bg-white/85 p-7 backdrop-blur-sm lg:col-span-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={PIPELINE_STAGES[activeStage].step}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-[#4B4FBF]">
                    Stage {PIPELINE_STAGES[activeStage].step} / 05
                  </div>
                  <h3 className="mt-2 font-display text-2xl font-bold">{PIPELINE_STAGES[activeStage].name}</h3>
                  <p className="mt-2 text-base text-[#111111]/75">{PIPELINE_STAGES[activeStage].detail}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="rounded-[20px] border border-[#4B4FBF]/25 bg-[#DEDCF0]/60 p-7 backdrop-blur-sm lg:col-span-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-bold">Key Safeguards</h3>
                <motion.div
                  animate={{
                    scale: checkedCount >= SAFEGUARDS.length ? [1, 1.12, 1] : 1,
                    boxShadow:
                      checkedCount >= SAFEGUARDS.length
                        ? '0 0 22px rgba(75, 79, 191, 0.5)'
                        : '0 0 0px rgba(0,0,0,0)',
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    checkedCount >= SAFEGUARDS.length ? 'bg-[#4B4FBF] text-white' : 'bg-white text-[#2E2F8F]'
                  }`}
                >
                  {checkedCount >= SAFEGUARDS.length ? <Lock className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  <span>{checkedCount >= SAFEGUARDS.length ? 'Verified' : 'Checking'}</span>
                </motion.div>
              </div>
              <ul className="space-y-2.5" role="list">
                {SAFEGUARDS.map((s, idx) => (
                  <li key={s} className="flex items-center gap-3 rounded-xl bg-white/85 px-4 py-3 text-sm font-medium">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${
                        idx < checkedCount ? 'bg-[#4B4FBF] text-white' : 'border border-[#4B4FBF]/40 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <span className="mr-2 text-xs font-bold uppercase tracking-[0.16em] text-[#2E2F8F]">Stack</span>
            {STACK.map((t) => (
              <MagneticButton
                key={t}
                strength={0.22}
                className="rounded-full border border-black/10 bg-white/90 px-4 py-2 text-xs font-semibold text-[#111111] shadow-sm hover:border-[#4B4FBF] hover:text-[#4B4FBF]"
              >
                {t}
              </MagneticButton>
            ))}
          </div>
        </div>
      </section>

      {/* 6. QUALITATIVE OPPORTUNITY (3D Extruded Donut Chart, no unverified market numbers) */}
      <section id="pitch-market" className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Badge>06 · Qualitative Opportunity</Badge>
          <SplitHeading
            text="Market & Business Potential"
            className="mt-4 text-3xl font-bold leading-tight text-[#111111] sm:text-5xl"
          />

          <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div
              data-cursor="view"
              className="flex flex-col justify-between rounded-[20px] border border-[#4B4FBF]/20 bg-white/40 p-8 backdrop-blur-sm lg:col-span-5"
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
                <span>Definition Taxonomy</span>
                <span>Agents vs Skills</span>
              </div>
              <div className="my-12 text-center">
                <p className="text-xs font-medium text-[#111111]/65">
                  3D extruded donut chart animates sweep on scroll
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2 rounded-xl bg-white/85 px-3 py-2.5 font-semibold">
                  <span className="h-3 w-3 rounded-full bg-[#4B4FBF]" /> Agents
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-white/85 px-3 py-2.5 font-semibold">
                  <span className="h-3 w-3 rounded-full bg-[#DEDCF0] ring-1 ring-[#4B4FBF]/40" /> Skills
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-5 lg:col-span-7">
              <div className="rounded-[20px] border border-black/10 bg-white/90 p-7">
                <h3 className="font-display text-2xl font-bold">Qualitative Opportunity</h3>
                <p className="mt-2 text-lg text-[#111111]/80">
                  Multi-platform AI development needs portability, verification, reuse, and governance.
                </p>
              </div>
              <div className="rounded-[20px] border border-black/10 bg-white/90 p-7">
                <h3 className="font-display text-xl font-bold">Possible Models (hypotheses, not validated)</h3>
                <ul className="mt-3 space-y-2 text-sm text-[#111111]/80" role="list">
                  <li>• Hosted team workspace or enterprise governance</li>
                  <li>• Private catalogs &amp; access controls</li>
                  <li>• Managed integrations &amp; support</li>
                </ul>
              </div>
              <div className="flex items-center gap-3 rounded-[20px] border border-[#111111]/15 bg-[#FFF3B0] px-6 py-4 text-sm font-bold text-[#111111]">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <span>No TAM or revenue figures claimed.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. ROADMAP & CLOSE (3D Rocket + Exhaust + Velocity Shake + Scrubbed Closing Quote) */}
      <section
        id="pitch-roadmap"
        className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center bg-[#14143A]/85 py-28 text-[#FAFAFC] backdrop-blur-[2px]"
      >
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Badge>07 · Scalability, Roadmap &amp; Close</Badge>
          <SplitHeading
            text="Scaling from portable definitions to trusted agent ecosystems."
            className="mt-4 text-3xl font-bold leading-tight text-[#FAFAFC] sm:text-5xl"
          />

          <div className="mt-12 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
            <div
              data-cursor="view"
              className="flex min-h-[260px] flex-col justify-between rounded-[20px] border border-[#DEDCF0]/20 bg-[#1B1C4B]/45 p-6 backdrop-blur-sm lg:col-span-4 lg:min-h-[420px]"
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#DEDCF0]">
                <span>Launch Trajectory</span>
                <RocketLineArt className="h-8 w-8 text-[#FFF3B0]" />
              </div>
              <p className="my-auto text-center text-xs text-[#DEDCF0]/75">
                3D rocket with particle exhaust &amp; Lenis velocity shake launches as you scroll
              </p>
              <div className="flex items-center justify-between text-xs font-semibold text-[#DEDCF0]">
                <span>Active Horizon</span>
                <Badge variant="indigo">{ROADMAP[litRoadmap]?.phase}</Badge>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-8">
              {ROADMAP.map((r, idx) => (
                <div
                  key={r.phase}
                  className={`rounded-[20px] border p-6 transition-all ${
                    idx <= litRoadmap
                      ? 'border-[#FFF3B0]/60 bg-[#2E2F8F]/75'
                      : 'border-white/10 bg-[#1A1B47]/55 opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF3B0] font-display text-sm font-bold text-[#111111]">
                      {r.num}
                    </span>
                    <h3 className="font-display text-2xl font-bold">{r.phase}</h3>
                  </div>
                  <p className="mt-3 text-base text-[#DEDCF0]">{r.items}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-20 border-t border-white/15 pt-14">
            <SplitHeading
              as="h3"
              mode="words"
              scrub
              text="Build an agent once. Make it portable, verifiable, and reusable everywhere."
              className="max-w-5xl text-3xl font-bold leading-[1.15] text-[#FAFAFC] sm:text-5xl lg:text-6xl"
            />
          </div>
        </div>
      </section>

      {/* 8. IF WE HAD MORE TIME */}
      <section className="pitch-wipe relative z-10 flex min-h-screen flex-col justify-center py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Badge>08 · If We Had More Time</Badge>
          <SplitHeading
            text="If We Had More Time"
            className="mt-4 text-3xl font-bold leading-tight text-[#111111] sm:text-5xl"
          />
          <p className="mt-4 max-w-3xl text-lg text-[#111111]/75">
            Envisioning the next evolution of KDesk-Catalog to empower even more advanced AI agent development.
          </p>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {MORE_TIME.map((m) => {
              const open = expandedMore === m.id;
              return (
                <motion.div
                  key={m.id}
                  layout
                  transition={{ layout: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } }}
                  className={`overflow-hidden rounded-[20px] border ${
                    open ? 'border-[#4B4FBF] bg-white shadow-md' : 'border-black/10 bg-white/85'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setExpandedMore(open ? null : m.id)}
                    className="flex w-full items-center justify-between p-7 text-left"
                  >
                    <div>
                      <Badge>{m.badge}</Badge>
                      <h3 className="mt-3 font-display text-2xl font-bold">{m.title}</h3>
                    </div>
                    <ChevronDown
                      className={`h-5 w-5 transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-7 pb-7 text-base text-[#111111]/75"
                      >
                        <div className="border-t border-black/10 pt-4">{m.desc}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FOOTER / CTA (Intensified background shader) */}
      <footer
        id="pitch-footer"
        className="relative z-10 overflow-hidden bg-[#14143A]/85 px-4 pb-12 pt-28 text-[#FAFAFC] backdrop-blur-[2px] sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col items-start justify-between gap-10 border-b border-white/15 pb-16 lg:flex-row lg:items-end">
            <div>
              <Badge>Ready for Universal Agents</Badge>
              <h2 className="mt-5 font-display text-5xl font-bold tracking-tight sm:text-7xl lg:text-8xl">
                KDesk-Catalog
              </h2>
            </div>

            <MagneticButton
              onClick={() => navigate('/catalog')}
              className="inline-flex items-center gap-3 rounded-full bg-[#FFF3B0] px-8 py-4 text-base font-bold text-[#111111] transition hover:bg-white"
            >
              Explore the Catalog
            </MagneticButton>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-6">
            <span className="text-sm font-medium text-[#DEDCF0]/80">
              Built by Team KDesk · Universal Trust &amp; Compatibility Layer
            </span>
            <MagneticButton
              onClick={() => shaderState.scrollToTop()}
              className="inline-flex items-center gap-2 rounded-full border border-[#DEDCF0]/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#FAFAFC] hover:border-white"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              Back to top
            </MagneticButton>
          </div>
        </div>
      </footer>
    </div>
  );
}
