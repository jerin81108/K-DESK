import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Github, LogOut, ShieldCheck } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { shaderState } from './effects/ShaderBackdrop';
import { Button } from './ui/button';
import { Input } from './ui/input';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/pitch', label: 'Pitch' },
  { to: '/catalog', label: 'Catalog' },
  { to: '/editor', label: 'Define' },
  { to: '/convert', label: 'Convert' },
  { to: '/doctor', label: 'Doctor' },
  { to: '/publish', label: 'Publish' },
  { to: '/admin', label: 'Admin' },
  { to: '/docs', label: 'Docs' },
];

export function Navbar() {
  const { pathname } = useLocation();
  const { session, isSupabaseConfigured, signInWithGitHub, signInWithToken, signOut } =
    useAuth();
  const [showTokenPrompt, setShowTokenPrompt] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      setScrollPct((prev) =>
        Math.abs(prev - shaderState.scrollProgress) > 0.002
          ? shaderState.scrollProgress
          : prev
      );
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-[#FAFAFC]/85 backdrop-blur-md">
      {/* Scroll progress indicator */}
      <div aria-hidden="true" className="h-[3px] w-full bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-[#4B4FBF] via-[#7A7EE6] to-[#2E2F8F] transition-[width] duration-75"
          style={{ width: `${Math.min(100, Math.max(0, scrollPct * 100))}%` }}
        />
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-[#111111]">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#4B4FBF] text-white shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="text-base font-bold">KDesk-Catalog</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => {
            const active =
              link.to === '/' ? pathname === '/' : pathname.startsWith(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  'relative rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                  active ? 'text-[#2E2F8F]' : 'text-[#111111]/70 hover:text-[#111111]'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-[#DEDCF0]"
                  />
                )}
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {session ? (
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-[#DEDCF0]/70 px-3 py-1.5 text-xs font-semibold text-[#2E2F8F]">
                @{session.username}
              </span>
              <Button size="sm" variant="ghost" onClick={signOut} aria-label="Sign out">
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : isSupabaseConfigured ? (
            <Button size="sm" onClick={signInWithGitHub}>
              <Github className="h-3.5 w-3.5" />
              Sign in with GitHub
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setShowTokenPrompt((s) => !s)}>
              Sign in (Token)
            </Button>
          )}
        </div>
      </div>

      {showTokenPrompt && !session && (
        <div className="border-t border-black/10 bg-[#DEDCF0]/45 px-4 py-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              signInWithToken(tokenInput);
              setShowTokenPrompt(false);
            }}
            className="mx-auto flex max-w-2xl items-center gap-2"
          >
            <Input
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste Supabase/API Bearer token..."
              aria-label="Bearer token"
              className="h-8 text-xs"
            />
            <Button type="submit" size="sm">
              Connect
            </Button>
          </form>
        </div>
      )}
    </header>
  );
}
