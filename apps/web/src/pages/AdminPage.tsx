import { useEffect, useState } from 'react';
import { CAPABILITIES, type Capability } from '@kdesk/core';
import { Shield, SlidersHorizontal, ScrollText } from 'lucide-react';
import { fetchItems, type CatalogItem } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface AuditLogEntry {
  id: string;
  actor_name: string;
  action: string;
  target_type: string;
  target_id: string;
  created_at: string;
}

export function AdminPage() {
  const { session } = useAuth();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  const [orgSlug, setOrgSlug] = useState('acme-eng');
  const [blockedCaps, setBlockedCaps] = useState<Capability[]>(['run_shell']);
  const [minTrustScore, setMinTrustScore] = useState(70);
  const [requireApproval, setRequireApproval] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchItems({}).then((res) => setItems(res.items));

    if (session?.accessToken) {
      fetch(`${API_URL}/v1/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.logs) setLogs(json.logs as AuditLogEntry[]);
        })
        .catch(() => undefined);
    }
  }, [session?.accessToken]);

  const toggleBlockedCap = (cap: Capability) => {
    setBlockedCaps((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  };

  const handleItemStatus = async (
    name: string,
    nextStatus: 'approved' | 'revoked'
  ) => {
    if (!session?.accessToken) {
      setStatusMessage('Sign in with an admin/maintainer token to update item status.');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/v1/admin/items/${encodeURIComponent(name)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setStatusMessage((j.message as string) ?? `Failed (HTTP ${res.status})`);
        return;
      }
      setItems((prev) =>
        prev.map((i) => (i.name === name ? { ...i, status: nextStatus } : i))
      );
      setStatusMessage(`Updated ${name} status to ${nextStatus}.`);
    } catch {
      setStatusMessage('Unable to reach API server.');
    }
  };

  const handleSaveOrgPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.accessToken) {
      setStatusMessage('Sign in with an admin/maintainer token to update org policy.');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/v1/orgs/${encodeURIComponent(orgSlug)}/policy`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          blocked_capabilities: blockedCaps,
          min_trust_score: minTrustScore,
          require_approval: requireApproval,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setStatusMessage((j.message as string) ?? `Policy update failed (HTTP ${res.status})`);
        return;
      }
      setStatusMessage(`Saved governance policy for ${orgSlug}.`);
    } catch {
      setStatusMessage('Unable to reach API server.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Organisation &amp; Admin Governance</h1>
        <p className="mt-1 text-sm text-[#111111]/70">
          Approve or revoke catalog definitions, configure capability policies, and inspect audit logs.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#4B4FBF]/30 bg-[#DEDCF0]/60 px-4 py-2.5 text-xs font-medium text-[#2E2F8F]">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Org Policy */}
        <Card variant="lavender" className="space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2 text-base font-bold text-[#2E2F8F]">
            <SlidersHorizontal className="h-4 w-4" />
            <h2>Organisation Policy</h2>
          </div>

          <form onSubmit={handleSaveOrgPolicy} className="space-y-4">
            <div>
              <label htmlFor="org-slug" className="text-xs font-semibold">
                Organisation Slug
              </label>
              <Input
                id="org-slug"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>

            <div>
              <span className="text-xs font-semibold">Blocked Capabilities</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {CAPABILITIES.map((cap) => {
                  const blocked = blockedCaps.includes(cap);
                  return (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => toggleBlockedCap(cap)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-xs transition-colors ${
                        blocked
                          ? 'bg-red-600 text-white'
                          : 'bg-white text-[#111111] ring-1 ring-black/15'
                      }`}
                    >
                      {blocked ? `Block ${cap}` : cap}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="min-trust-policy" className="text-xs font-semibold">
                Minimum Trust Score ({minTrustScore}/100)
              </label>
              <input
                id="min-trust-policy"
                type="range"
                min={0}
                max={100}
                step={5}
                value={minTrustScore}
                onChange={(e) => setMinTrustScore(Number(e.target.value))}
                className="mt-1 w-full accent-[#4B4FBF]"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                className="h-4 w-4 accent-[#4B4FBF]"
              />
              Require maintainer approval for new items
            </label>

            <div>
              <Button type="submit" size="sm">
                Save Policy
              </Button>
            </div>
          </form>
        </Card>

        {/* Item Moderation */}
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-2 text-base font-bold">
            <Shield className="h-4 w-4 text-[#4B4FBF]" />
            <h2>Catalog Moderation</h2>
          </div>

          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/10 bg-[#FAFAFC] px-4 py-3 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{item.name}</span>
                    <Badge variant={item.status === 'approved' ? 'stable' : 'warn'}>
                      {item.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-[#111111]/60">
                    v{item.latest_version} · Trust {item.trust_score}/100
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleItemStatus(item.name, 'approved')}
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleItemStatus(item.name, 'revoked')}
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Audit Log */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-base font-bold">
          <ScrollText className="h-4 w-4 text-[#4B4FBF]" />
          <h2>Audit Log</h2>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-[#111111]/65">
            No audit events loaded yet (sign in with an admin/maintainer token connected to the API to inspect live audit events).
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/10 text-[#2E2F8F]">
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Target</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-black/5">
                    <td className="py-2 pr-4 font-mono font-semibold">{log.action}</td>
                    <td className="py-2 pr-4">@{log.actor_name}</td>
                    <td className="py-2 pr-4 font-mono">{log.target_id}</td>
                    <td className="py-2 text-[#111111]/60">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
