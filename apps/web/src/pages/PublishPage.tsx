import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { DoctorReport, TrustReport } from '@kdesk/core';
import {
  publishItemApi,
  SAMPLE_INSTRUCTIONS,
  SAMPLE_UA_YAML,
  verifyBundleClient,
} from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

const STEPS = ['Define', 'Verify', 'Review', 'Publish'] as const;
const EDITOR_HANDOFF_KEY = 'kdesk_publish_handoff';

export function PublishPage() {
  const { session, isSupabaseConfigured, signInWithGitHub } = useAuth();
  const [step, setStep] = useState(0);

  const [uaYaml, setUaYaml] = useState(() => {
    try {
      const saved = localStorage.getItem(EDITOR_HANDOFF_KEY);
      if (saved) return (JSON.parse(saved) as { uaYaml?: string }).uaYaml ?? SAMPLE_UA_YAML;
    } catch {
      // ignore
    }
    return SAMPLE_UA_YAML;
  });

  const [instructions, setInstructions] = useState(() => {
    try {
      const saved = localStorage.getItem(EDITOR_HANDOFF_KEY);
      if (saved)
        return (JSON.parse(saved) as { instructions?: string }).instructions ?? SAMPLE_INSTRUCTIONS;
    } catch {
      // ignore
    }
    return SAMPLE_INSTRUCTIONS;
  });

  const [changelog, setChangelog] = useState('Initial verified release');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [orgSlug, setOrgSlug] = useState('');

  const [doctor, setDoctor] = useState<DoctorReport | undefined>();
  const [trust, setTrust] = useState<TrustReport | undefined>();
  const [verifyIssues, setVerifyIssues] = useState<
    Array<{ path: string; message: string; severity: string }>
  >([]);

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedName, setPublishedName] = useState<string | null>(null);

  useEffect(() => {
    verifyBundleClient({ uaYaml, instructions }).then((res) => {
      setDoctor(res.doctor);
      setTrust(res.trust);
      setVerifyIssues(res.issues);
    });
  }, [uaYaml, instructions]);

  const canProceedVerify = Boolean(doctor?.healthy && trust && !trust.criticalFailed);

  const handlePublish = async () => {
    if (!session) {
      setPublishError('Sign in first to publish to the catalog.');
      return;
    }
    setPublishing(true);
    setPublishError(null);

    const res = await publishItemApi(
      {
        uaYaml,
        instructions,
        changelog,
        visibility,
        orgSlug: orgSlug.trim() || undefined,
      },
      session.accessToken
    );

    setPublishing(false);
    if (!res.ok) {
      setPublishError(res.message);
      return;
    }
    setPublishedName(res.item.name);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Publish Flow</h1>
        <p className="mt-1 text-sm text-[#111111]/70">
          Define, verify trust &amp; compatibility, review manifest hash, and publish an immutable semver version.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              if (idx <= 1 || canProceedVerify) setStep(idx);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
              step === idx
                ? 'border-[#4B4FBF] bg-[#4B4FBF] text-white'
                : idx < step
                ? 'border-[#4B4FBF]/30 bg-[#DEDCF0] text-[#2E2F8F]'
                : 'border-black/10 bg-white text-[#111111]/60'
            }`}
          >
            <span>0{idx + 1}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Step 1: Define */}
      {step === 0 && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">1. Define Bundle &amp; Release Metadata</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="pub-yaml" className="text-xs font-semibold">
                ua.yaml
              </label>
              <textarea
                id="pub-yaml"
                rows={12}
                value={uaYaml}
                onChange={(e) => setUaYaml(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="pub-instr" className="text-xs font-semibold">
                instructions.md
              </label>
              <textarea
                id="pub-instr"
                rows={12}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="pub-changelog" className="text-xs font-semibold">
                Changelog
              </label>
              <Input
                id="pub-changelog"
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="pub-vis" className="text-xs font-semibold">
                Visibility
              </label>
              <select
                id="pub-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                className="mt-1 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option value="public">Public catalog</option>
                <option value="private">Private (organisation only)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pub-org" className="text-xs font-semibold">
                Organisation Slug (optional)
              </label>
              <Input
                id="pub-org"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                placeholder="acme-eng"
                className="mt-1 font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={() => setStep(1)}>Next: Verify Trust &amp; Doctor →</Button>
          </div>
        </Card>
      )}

      {/* Step 2: Verify */}
      {step === 1 && (
        <Card className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">2. Doctor &amp; Trust Verification</h2>
            {trust && (
              <Badge variant={trust.canPublish ? 'stable' : 'warn'}>
                Score {trust.score}/100 · {trust.canPublish ? 'Pass' : 'Critical Blocked'}
              </Badge>
            )}
          </div>

          {!trust && verifyIssues.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              {verifyIssues.map((iss, idx) => (
                <div key={idx}>
                  {iss.path}: {iss.message}
                </div>
              ))}
            </div>
          )}

          {trust && (
            <div className="space-y-2.5">
              {trust.checks.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between rounded-xl border border-black/10 bg-[#FAFAFC] px-4 py-3 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    {c.passed ? (
                      <ShieldCheck className="mt-0.5 h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-4 w-4 text-red-600" />
                    )}
                    <div>
                      <div className="font-semibold">{c.label}</div>
                      <div className="text-[#111111]/70">{c.details}</div>
                    </div>
                  </div>
                  <Badge variant={c.passed ? 'stable' : 'warn'}>
                    {c.passed ? 'PASS' : c.severity}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {trust?.criticalFailed && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
              Critical trust check failed. Publishing is blocked until dangerous patterns or sandbox issues are resolved.
            </div>
          )}

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(0)}>
              ← Back to Define
            </Button>
            <Button onClick={() => setStep(2)} disabled={!canProceedVerify}>
              Next: Review →
            </Button>
          </div>
        </Card>
      )}

      {/* Step 3: Review */}
      {step === 2 && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">3. Review Immutable Release</h2>
          <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#DEDCF0]/55 p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="font-bold text-[#2E2F8F]">Trust Score:</span>{' '}
              {trust?.score}/100
            </div>
            <div>
              <span className="font-bold text-[#2E2F8F]">Visibility:</span> {visibility}
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold text-[#2E2F8F]">Bundle SHA-256:</span>{' '}
              <span className="break-all font-mono">{trust?.contentHash}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="font-bold text-[#2E2F8F]">Changelog:</span> {changelog}
            </div>
          </div>

          <div className="flex justify-between">
            <Button variant="outline" onClick={() => setStep(1)}>
              ← Back to Verify
            </Button>
            <Button onClick={() => setStep(3)}>Proceed to Publish →</Button>
          </div>
        </Card>
      )}

      {/* Step 4: Publish */}
      {step === 3 && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">4. Publish to Catalog</h2>

          {!session ? (
            <div className="rounded-xl border border-black/10 bg-[#FFF3B0] p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold">
                <Lock className="h-4 w-4" />
                <span>Authentication required to publish</span>
              </div>
              <p className="mt-1 text-xs text-[#111111]/80">
                Sign in via GitHub (Supabase Auth) or configure an API Bearer token in the navbar.
              </p>
              {isSupabaseConfigured && (
                <Button size="sm" className="mt-3" onClick={signInWithGitHub}>
                  Sign in with GitHub
                </Button>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#111111]/75">
              Publishing as <strong>@{session.username}</strong> ({session.provider})
            </div>
          )}

          {publishError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
              {publishError}
            </div>
          )}

          {publishedName ? (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <div className="flex items-center gap-2 font-bold">
                <Check className="h-4 w-4" />
                <span>Published {publishedName} successfully!</span>
              </div>
              <Link
                to={`/items/${publishedName}`}
                className="inline-block text-xs font-semibold text-[#4B4FBF] underline"
              >
                View item in Catalog →
              </Link>
            </div>
          ) : (
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>
                ← Back to Review
              </Button>
              <Button onClick={handlePublish} disabled={publishing || !session || !canProceedVerify}>
                {publishing ? 'Publishing...' : 'Publish Version'}
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
