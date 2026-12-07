import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { fetchItems, fetchPlatforms, type CatalogItem } from '../lib/api';
import type { PlatformInfo } from '@kdesk/core';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [type, setType] = useState('all');
  const [platform, setPlatform] = useState('all');
  const [tag, setTag] = useState('');
  const [minTrust, setMinTrust] = useState(0);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPlatforms().then(setPlatforms);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchItems({ q, type, platform, tag: tag.trim() || undefined, minTrust }).then(
      (res) => {
        if (!active) return;
        setItems(res.items);
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [q, type, platform, tag, minTrust]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Catalog</h1>
        <p className="mt-1 text-sm text-[#111111]/70">
          Search verified, versioned AI coding agents and skills.
        </p>
      </div>

      {/* Filters bar */}
      <Card variant="lavender" className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#111111]/45" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSearchParams(e.target.value ? { q: e.target.value } : {});
            }}
            placeholder="Search name, description, tag..."
            aria-label="Filter catalog by keyword"
            className="pl-10"
          />
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
          >
            <option value="all">All types</option>
            <option value="skill">Skills</option>
            <option value="agent">Agents</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
          >
            <option value="all">All platforms</option>
            {platforms
              .filter((p) => p.implemented)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <Input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="Tag (e.g. sql)"
            aria-label="Filter by tag"
          />
        </div>

        <div className="flex flex-col justify-center md:col-span-1">
          <label className="text-[11px] font-semibold text-[#2E2F8F]" htmlFor="min-trust">
            Trust ≥ {minTrust}
          </label>
          <input
            id="min-trust"
            type="range"
            min={0}
            max={100}
            step={5}
            value={minTrust}
            onChange={(e) => setMinTrust(Number(e.target.value))}
            className="accent-[#4B4FBF]"
          />
        </div>
      </Card>

      {loading ? (
        <p className="text-sm text-[#111111]/60">Loading catalog definitions...</p>
      ) : items.length === 0 ? (
        <Card className="py-12 text-center">
          <p className="text-sm font-medium text-[#111111]/70">
            No catalog definitions match the current filters.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link key={item.id} to={`/items/${item.name}`} className="group block">
              <Card className="flex h-full flex-col justify-between transition-all group-hover:border-[#4B4FBF]">
                <div>
                  <div className="flex items-center justify-between">
                    <Badge>{item.type}</Badge>
                    <Badge variant={item.trust_score >= 80 ? 'stable' : 'warn'}>
                      Trust {item.trust_score}/100
                    </Badge>
                  </div>
                  <h2 className="mt-3 text-lg font-bold group-hover:text-[#4B4FBF]">
                    {item.name}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#111111]/70">
                    {item.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-black/5 pt-3 text-xs text-[#111111]/60">
                  <span>@{item.author_name}</span>
                  <span className="font-mono">v{item.latest_version}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
