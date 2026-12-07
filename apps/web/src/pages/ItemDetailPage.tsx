import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, Copy, ShieldAlert, ShieldCheck } from 'lucide-react';
import { fetchItemDetail, type CatalogItem, type ItemVersion } from '../lib/api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

const INSTALL_PLATFORMS = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'cursor', label: 'Cursor' },
];

export function ItemDetailPage() {
  const { name = '' } = useParams();
  const [data, setData] = useState<{ item: CatalogItem; versions: ItemVersion[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [installTab, setInstallTab] = useState('claude-code');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetchItemDetail(name).then((res) => {
      setData(res);
      if (res && res.versions[0]) {
        setSelectedVersion(res.versions[0].version);
      }
      setLoading(false);
    });
  }, [name]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[#111111]/60 sm:px-6 lg:px-8">
        Loading item details...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <Card>
          <p className="text-sm font-medium">Definition "{name}" was not found.</p>
          <Link to="/catalog" className="mt-4 inline-block text-sm font-semibold text-[#4B4FBF]">
            ← Back to Catalog
          </Link>
        </Card>
      </div>
    );
  }

  const { item, versions } = data;
  const activeVer = versions.find((v) => v.version === selectedVersion) ?? versions[0];
  const installCmd = `npx kdesk install ${item.name}@${activeVer.version} --platform ${installTab}`;

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/catalog"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2E2F8F] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Catalog
      </Link>

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{item.type}</Badge>
            <Badge variant="indigo">v{activeVer.version}</Badge>
            <Badge variant={activeVer.trust_score >= 80 ? 'stable' : 'warn'}>
              Trust {activeVer.trust_score}/100
            </Badge>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">{item.name}</h1>
          <p className="mt-2 max-w-3xl text-base text-[#111111]/75">{item.description}</p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="version-select" className="text-xs font-semibold text-[#111111]/65">
            Immutable Version
          </label>
          <select
            id="version-select"
            value={activeVer.version}
            onChange={(e) => setSelectedVersion(e.target.value)}
            className="h-9 rounded-xl border border-black/15 bg-white px-3 font-mono text-xs"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.version}>
                v{v.version}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Install tabs + Trust breakdown + Changelog */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <h2 className="text-lg font-bold">Install</h2>
            <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Install platform">
              {INSTALL_PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={installTab === p.id}
                  onClick={() => setInstallTab(p.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    installTab === p.id
                      ? 'bg-[#4B4FBF] text-white'
                      : 'bg-[#DEDCF0]/60 text-[#2E2F8F] hover:bg-[#DEDCF0]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={installTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#111111] px-4 py-3 font-mono text-xs text-white"
              >
                <span className="truncate">{installCmd}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleCopy}
                  aria-label="Copy install command"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </motion.div>
            </AnimatePresence>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Trust Verification Breakdown</h2>
              <span className="font-mono text-xs text-[#111111]/60">
                Score: {activeVer.trust_report.score}/100
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {activeVer.trust_report.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-black/10 bg-[#FAFAFC] px-4 py-3 text-sm"
                >
                  <div className="flex items-start gap-2.5">
                    {chk.passed ? (
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <div>
                      <div className="font-semibold">{chk.label}</div>
                      <div className="text-xs text-[#111111]/65">{chk.details}</div>
                    </div>
                  </div>
                  <Badge variant={chk.passed ? 'stable' : 'warn'}>
                    {chk.passed ? 'PASS' : chk.severity}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-lg font-bold">Changelog &amp; Version History</h2>
            <ul className="mt-4 space-y-3" role="list">
              {versions.map((v) => (
                <li
                  key={v.id}
                  className="rounded-xl border border-black/10 bg-[#FAFAFC] px-4 py-3 text-sm"
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-[#2E2F8F]">v{v.version}</span>
                    <span className="text-[#111111]/55">SHA-256: {v.content_hash.slice(0, 16)}…</span>
                  </div>
                  <p className="mt-1 text-[#111111]/80">{v.changelog}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Right: Permissions & Hash summary */}
        <div className="space-y-6 lg:col-span-4">
          <Card variant="lavender">
            <h2 className="text-lg font-bold">Permissions Summary</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#2E2F8F]">
                  Capabilities
                </dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {activeVer.manifest.capabilities.map((c) => (
                    <Badge key={c} variant="indigo">
                      {c}
                    </Badge>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#2E2F8F]">
                  Paths
                </dt>
                <dd className="mt-1 font-mono text-xs">
                  {activeVer.manifest.permissions.paths.length > 0
                    ? activeVer.manifest.permissions.paths.join(', ')
                    : 'None declared'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#2E2F8F]">
                  Shell Execution
                </dt>
                <dd className="mt-1 font-medium">
                  {activeVer.manifest.permissions.shell ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#2E2F8F]">
                  Bundle SHA-256
                </dt>
                <dd className="mt-1 break-all font-mono text-[11px] text-[#111111]/75">
                  {activeVer.content_hash}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
