import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { SAMPLE_INSTRUCTIONS, SAMPLE_UA_YAML, verifyBundleClient } from '../lib/api';
import type { DoctorReport, TrustReport } from '@kdesk/core';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';

export function DoctorPage() {
  const [uaYaml, setUaYaml] = useState(SAMPLE_UA_YAML);
  const [instructions, setInstructions] = useState(SAMPLE_INSTRUCTIONS);
  const [doctor, setDoctor] = useState<DoctorReport | undefined>();
  const [trust, setTrust] = useState<TrustReport | undefined>();
  const [issues, setIssues] = useState<Array<{ path: string; message: string; severity: string }>>([]);

  useEffect(() => {
    verifyBundleClient({ uaYaml, instructions }).then((res) => {
      setDoctor(res.doctor);
      setTrust(res.trust);
      setIssues(res.issues);
    });
  }, [uaYaml, instructions]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Doctor &amp; Trust Report</h1>
        <p className="mt-1 text-sm text-[#111111]/70">
          Inspect schema validity, compatibility checks, dangerous patterns, and 0–100 Trust Score.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="space-y-4 lg:col-span-5">
          <div>
            <label htmlFor="doc-yaml" className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
              ua.yaml
            </label>
            <textarea
              id="doc-yaml"
              rows={12}
              value={uaYaml}
              onChange={(e) => setUaYaml(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs"
            />
          </div>
          <div>
            <label htmlFor="doc-instr" className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
              instructions.md
            </label>
            <textarea
              id="doc-instr"
              rows={7}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs"
            />
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          {trust && (
            <Card variant="lavender">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
                    Trust Score
                  </div>
                  <div className="mt-1 text-4xl font-bold tabular-nums">{trust.score}/100</div>
                </div>
                <Badge variant={trust.canPublish ? 'stable' : 'warn'}>
                  {trust.canPublish ? 'Publish Allowed' : 'Publish Blocked'}
                </Badge>
              </div>
              <div className="mt-3 break-all font-mono text-[11px] text-[#111111]/70">
                SHA-256: {trust.contentHash}
              </div>

              <div className="mt-4 space-y-2">
                {trust.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between rounded-xl bg-white/85 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-start gap-2">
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
                    <span className="font-mono font-semibold">{c.scoreImpact}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {doctor && (
            <Card>
              <h2 className="text-lg font-bold">Doctor Diagnostics</h2>
              <div className="mt-3 space-y-2">
                {doctor.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-black/10 bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{c.label}:</span>{' '}
                      <span className="text-[#111111]/70">{c.message}</span>
                    </div>
                    <Badge variant={c.passed ? 'stable' : 'warn'}>
                      {c.passed ? 'OK' : c.severity}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {!doctor && issues.length > 0 && (
            <Card>
              <h2 className="text-lg font-bold text-red-700">Validation Errors</h2>
              <ul className="mt-2 space-y-1 text-xs text-red-800">
                {issues.map((iss, idx) => (
                  <li key={idx}>
                    {iss.path}: {iss.message}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
