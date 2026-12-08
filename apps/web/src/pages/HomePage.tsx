import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Play, Search, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import type { PlatformInfo } from '@kdesk/core';
import { fetchItems, fetchPlatforms, type CatalogItem } from '../lib/api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { TiltSpotlightCard } from '../components/effects/TiltSpotlightCard';
import { MagneticButton } from '../components/effects/MagneticButton';
import { PuzzleLineArt } from '../components/effects/LineArt';

export function HomePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [featured, setFeatured] = useState<CatalogItem[]>([]);
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);

  useEffect(() => {
    fetchItems({}).then((r) => setFeatured(r.items.slice(0, 4)));
    fetchPlatforms().then(setPlatforms);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/catalog?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 lg:px-8">
      {/* Hero + Search */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-[20px] border border-[#4B4FBF]/15 bg-[#DEDCF0]/60 p-8 backdrop-blur-sm sm:p-12"
      >
        <Badge variant="indigo" className="gap-1.5">
          <PuzzleLineArt className="h-3.5 w-3.5" />
          Universal Agent (UA) Format
        </Badge>
        <h1 className="mt-4 max-w-3xl font-display text-3xl font-bold tracking-tight text-[#111111] sm:text-5xl">
          One portable definition for AI coding agents and skills.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#111111]/75 sm:text-lg">
          Define once in <code className="rounded bg-white/80 px-1.5 py-0.5 text-sm">ua.yaml</code>,
          verify trust &amp; path boundaries, convert across coding tools, and publish immutable
          semver versions.
        </p>

        <form onSubmit={handleSearch} className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#111111]/45" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skills and agents (e.g. typescript, postgres, review)..."
              aria-label="Search catalog"
              className="pl-10"
            />
          </div>
          <Button type="submit" size="md">
            Search Catalog
          </Button>
        </form>

        <div className="mt-6 flex flex-wrap gap-3">
          <MagneticButton
            onClick={() => navigate('/pitch')}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#111111] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4B4FBF]"
          >
            <Play className="h-3.5 w-3.5 text-[#FFF3B0]" />
            Interactive 3D Pitch
          </MagneticButton>
          <Link to="/convert">
            <Button variant="outline" size="sm">
              <Sparkles className="h-3.5 w-3.5 text-[#4B4FBF]" />
              Open Convert Playground
            </Button>
          </Link>
          <Link to="/doctor">
            <Button variant="outline" size="sm">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4B4FBF]" />
              Run Doctor &amp; Trust Check
            </Button>
          </Link>
        </div>
      </motion.section>

      {/* Featured Catalog Items */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold tracking-tight">Featured Definitions</h2>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#4B4FBF] hover:underline"
          >
            Browse all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {featured.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
            >
              <Link to={`/items/${item.name}`} className="group block h-full">
                <TiltSpotlightCard className="h-full">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge>{item.type}</Badge>
                      <span className="font-mono text-xs text-[#111111]/60">
                        v{item.latest_version}
                      </span>
                    </div>
                    <Badge variant="stable">Trust {item.trust_score}/100</Badge>
                  </div>

                  <h3 className="mt-3 text-lg font-bold text-[#111111] group-hover:text-[#4B4FBF]">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#111111]/70">
                    {item.description}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {item.platforms.map((p) => (
                      <span
                        key={p}
                        className="rounded-lg bg-[#FAFAFC] px-2 py-1 text-xs font-medium text-[#2E2F8F] ring-1 ring-black/10"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </TiltSpotlightCard>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Supported Platforms Grid */}
      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Supported Platforms</h2>
          <p className="mt-1 text-sm text-[#111111]/65">
            Extensible adapter registry targeting 45+ AI coding platforms.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {platforms.map((p, idx) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.3, delay: (idx % 6) * 0.04 }}
            >
              <TiltSpotlightCard className="flex h-full flex-col justify-between p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <Terminal className="h-4 w-4 text-[#4B4FBF]" />
                    <span>{p.label}</span>
                  </div>
                  <Badge variant={p.status}>{p.status}</Badge>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[#111111]/70">
                  {p.description}
                </p>
              </TiltSpotlightCard>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
