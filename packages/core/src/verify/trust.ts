import { stringify } from 'yaml';
import {
  BUNDLE_LIMITS,
  isSafeRelativePath,
  type UADefinition,
  type ValidationIssue,
} from '../schema/ua.js';

export type TrustSeverity = 'critical' | 'warning' | 'info';

export interface TrustCheckResult {
  id: string;
  label: string;
  severity: TrustSeverity;
  passed: boolean;
  scoreImpact: number;
  details: string;
  findings: string[];
}

export interface TrustReport {
  score: number;
  criticalFailed: boolean;
  canPublish: boolean;
  contentHash: string;
  signed: boolean;
  checks: TrustCheckResult[];
}

export interface TrustCheckOptions {
  rawYaml?: string;
  sandboxIssues?: ValidationIssue[];
}

interface PatternRule {
  label: string;
  regex: RegExp;
}

const DANGEROUS_COMMAND_PATTERNS: PatternRule[] = [
  { label: 'Piped remote shell execution (curl|bash / wget|sh)', regex: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:bash|sh|zsh)\b/i },
  { label: 'Destructive recursive delete (rm -rf)', regex: /\brm\s+-[^\n]*r[^\n]*f\b/i },
  { label: 'Reverse shell / netcat exec', regex: /\b(?:nc|ncat)\b[^\n]*-e\b|\/dev\/tcp\//i },
  { label: 'Dynamic code eval / exec injection', regex: /\b(?:eval|execSync|spawnSync)\s*\(/ },
];

const CREDENTIAL_PATTERNS: PatternRule[] = [
  { label: 'SSH private key path (~/.ssh)', regex: /~\/\.ssh|id_rsa|id_ed25519/i },
  { label: 'AWS credentials path (.aws/credentials)', regex: /\.aws\/credentials|AWS_SECRET_ACCESS_KEY/i },
  { label: 'System shadow/passwd read', regex: /\/etc\/(?:shadow|passwd)\b/i },
  { label: 'Secret/token env exfiltration', regex: /(?:SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY|GITHUB_TOKEN|NPM_TOKEN|\.env\b)/ },
];

const HIDDEN_NETWORK_PATTERNS: PatternRule[] = [
  { label: 'Shell HTTP request (curl/wget)', regex: /\b(?:curl|wget)\s+https?:\/\//i },
  { label: 'Programmatic HTTP fetch/request', regex: /\b(?:fetch|axios\.(?:get|post)|http\.request|https\.request)\s*\(/i },
];

function scanCorpus(
  files: Array<{ path: string; content: string }>,
  patterns: PatternRule[]
): string[] {
  const hits: string[] = [];
  for (const file of files) {
    for (const rule of patterns) {
      if (rule.regex.test(file.content)) {
        hits.push(`${file.path}: ${rule.label}`);
      }
    }
  }
  return hits;
}

/**
 * Computes a deterministic SHA-256 hex digest of the full UA bundle
 * (canonical `ua.yaml`, `instructions.md`, and sorted `assets/*`).
 */
export async function computeBundleSha256(
  ua: UADefinition,
  rawYaml?: string
): Promise<string> {
  const canonicalYaml = rawYaml ?? stringify(ua.manifest, { lineWidth: 100 });
  const sortedAssets = [...ua.assets].sort((a, b) => a.path.localeCompare(b.path));

  const chunks: string[] = [
    `FILE:ua.yaml\n${canonicalYaml.replace(/\r\n/g, '\n')}`,
    `FILE:instructions.md\n${ua.instructions.replace(/\r\n/g, '\n')}`,
  ];

  for (const asset of sortedAssets) {
    chunks.push(`FILE:${asset.path}\n${asset.content.replace(/\r\n/g, '\n')}`);
  }

  const payload = new TextEncoder().encode(chunks.join('\n---KDESK-BOUNDARY---\n'));
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', payload);
  return Array.from(new Uint8Array(digestBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Runs all Trust verification checks on a UA definition and produces a 0–100 Trust Score.
 * Publishing is blocked whenever `criticalFailed` is true.
 */
export async function runTrustChecks(
  ua: UADefinition,
  options: TrustCheckOptions = {}
): Promise<TrustReport> {
  const checks: TrustCheckResult[] = [];
  const corpus = [
    { path: 'instructions.md', content: ua.instructions },
    ...ua.assets.map((a) => ({ path: a.path, content: a.content })),
  ];

  // 1. Path sandboxing (permissions.paths + asset paths + any external sandboxIssues)
  const pathFindings: string[] = [];
  for (const p of ua.manifest.permissions.paths) {
    if (!isSafeRelativePath(p)) {
      pathFindings.push(`permissions.paths contains unsafe path: "${p}"`);
    }
  }
  for (const asset of ua.assets) {
    if (!isSafeRelativePath(asset.path)) {
      pathFindings.push(`assets contains unsafe path: "${asset.path}"`);
    }
  }
  for (const issue of options.sandboxIssues ?? []) {
    if (issue.code === 'SANDBOX_VIOLATION') {
      pathFindings.push(`${issue.path}: ${issue.message}`);
    }
  }

  checks.push({
    id: 'path-sandboxing',
    label: 'Path sandboxing & symlink isolation',
    severity: 'critical',
    passed: pathFindings.length === 0,
    scoreImpact: pathFindings.length === 0 ? 0 : -40,
    details:
      pathFindings.length === 0
        ? 'All declared paths and bundle assets stay within the sandbox root'
        : `${pathFindings.length} path sandbox violation(s) detected`,
    findings: pathFindings,
  });

  // 2. Dangerous command patterns
  const dangerFindings = scanCorpus(corpus, DANGEROUS_COMMAND_PATTERNS);
  checks.push({
    id: 'dangerous-commands',
    label: 'Dangerous shell & execution patterns',
    severity: 'critical',
    passed: dangerFindings.length === 0,
    scoreImpact: dangerFindings.length === 0 ? 0 : -45,
    details:
      dangerFindings.length === 0
        ? 'No destructive or remote-piped shell patterns found'
        : `Detected ${dangerFindings.length} dangerous execution pattern(s)`,
    findings: dangerFindings,
  });

  // 3. Credential read detection
  const credFindings = scanCorpus(corpus, CREDENTIAL_PATTERNS);
  checks.push({
    id: 'credential-access',
    label: 'Credential & secret exposure scan',
    severity: 'critical',
    passed: credFindings.length === 0,
    scoreImpact: credFindings.length === 0 ? 0 : -35,
    details:
      credFindings.length === 0
        ? 'No credential files or secret token reads detected'
        : `Detected ${credFindings.length} potential credential access pattern(s)`,
    findings: credFindings,
  });

  // 4. Hidden network calls when network capability is undeclared
  const hasNetworkCap =
    ua.manifest.capabilities.includes('network') ||
    ua.manifest.permissions.network_hosts.length > 0;
  const networkHits = scanCorpus(corpus, HIDDEN_NETWORK_PATTERNS);
  const undeclaredNetFindings = hasNetworkCap ? [] : networkHits;

  checks.push({
    id: 'undeclared-network',
    label: 'Undeclared network call detection',
    severity: 'warning',
    passed: undeclaredNetFindings.length === 0,
    scoreImpact: undeclaredNetFindings.length === 0 ? 0 : -20,
    details:
      undeclaredNetFindings.length === 0
        ? hasNetworkCap
          ? 'Network usage aligns with declared network capability'
          : 'No hidden network calls found'
        : 'Found outbound network call(s) without declared "network" capability',
    findings: undeclaredNetFindings,
  });

  // 5. Permission vs description alignment check
  const descLower = ua.manifest.description.toLowerCase();
  const permMismatchFindings: string[] = [];

  const claimsReadOnly =
    /\bread[- ]?only\b|\bonly reads?\b|\bno writes?\b|\bno modifications?\b/.test(descLower);
  const claimsNoShell = /\bno shell\b|\bwithout shell\b|\bno bash\b/.test(descLower);
  const claimsOffline = /\boffline\b|\bno network\b|\bair[- ]?gapped\b/.test(descLower);

  if (claimsReadOnly && ua.manifest.capabilities.includes('write_files')) {
    permMismatchFindings.push('Description claims read-only, but "write_files" capability is declared');
  }
  if ((claimsReadOnly || claimsNoShell) && (ua.manifest.permissions.shell || ua.manifest.capabilities.includes('run_shell'))) {
    permMismatchFindings.push('Description claims read-only/no-shell, but shell execution is enabled');
  }
  if (claimsOffline && (ua.manifest.capabilities.includes('network') || ua.manifest.permissions.network_hosts.length > 0)) {
    permMismatchFindings.push('Description claims offline, but network capability/hosts are declared');
  }
  if (ua.manifest.permissions.network_hosts.includes('*')) {
    permMismatchFindings.push('Overly broad wildcard "*" in permissions.network_hosts');
  }

  checks.push({
    id: 'permission-scope-alignment',
    label: 'Permissions vs description alignment',
    severity: 'warning',
    passed: permMismatchFindings.length === 0,
    scoreImpact: permMismatchFindings.length === 0 ? 0 : -15,
    details:
      permMismatchFindings.length === 0
        ? 'Declared permissions align with description scope'
        : 'Permissions exceed or contradict what description claims',
    findings: permMismatchFindings,
  });

  // 6. Bundle size & file count limits
  const encoder = new TextEncoder();
  const totalBytes =
    encoder.encode(ua.instructions).byteLength +
    ua.assets.reduce((acc, a) => acc + (a.sizeBytes || encoder.encode(a.content).byteLength), 0);
  const sizeOk =
    ua.assets.length + 2 <= BUNDLE_LIMITS.maxFiles &&
    totalBytes <= BUNDLE_LIMITS.maxTotalBytes;

  checks.push({
    id: 'bundle-size-limits',
    label: 'Bundle size & file count limits',
    severity: 'critical',
    passed: sizeOk,
    scoreImpact: sizeOk ? 0 : -25,
    details: sizeOk
      ? 'Bundle size and file count are within safe bounds'
      : `Bundle exceeds upload limits (${ua.assets.length + 2} files, ${totalBytes} bytes)`,
    findings: sizeOk ? [] : ['Bundle exceeds BUNDLE_LIMITS'],
  });

  // 7. Publisher signature (optional info check)
  const signed = Boolean(ua.manifest.signature && ua.manifest.signature.trim().length >= 8);
  checks.push({
    id: 'publisher-signature',
    label: 'Publisher signature',
    severity: 'info',
    passed: signed,
    scoreImpact: signed ? 0 : -5,
    details: signed
      ? 'Optional publisher signature is present'
      : 'Unsigned bundle (optional publisher signature not provided)',
    findings: [],
  });

  const rawScore = checks.reduce((sum, c) => sum + c.scoreImpact, 100);
  const score = Math.max(0, Math.min(100, rawScore));
  const criticalFailed = checks.some((c) => c.severity === 'critical' && !c.passed);
  const contentHash = await computeBundleSha256(ua, options.rawYaml);

  return {
    score,
    criticalFailed,
    canPublish: !criticalFailed,
    contentHash,
    signed,
    checks,
  };
}
