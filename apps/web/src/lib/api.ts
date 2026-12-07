import {
  SEED_DEFINITIONS,
  defaultRegistry,
  runDoctor,
  runTrustChecks,
  validateInMemoryBundle,
  type ConvertOutput,
  type DoctorReport,
  type PlatformInfo,
  type TrustReport,
  type UAManifest,
} from '@kdesk/core';

export interface CatalogItem {
  id: string;
  name: string;
  type: 'agent' | 'skill';
  description: string;
  author_name: string;
  visibility: 'public' | 'private';
  status: 'pending' | 'approved' | 'revoked';
  latest_version: string;
  trust_score: number;
  platforms: string[];
  tags: string[];
  updated_at: string;
}

export interface ItemVersion {
  id: string;
  version: string;
  manifest: UAManifest;
  instructions: string;
  assets: Array<{ path: string; content: string; sizeBytes: number }>;
  content_hash: string;
  trust_score: number;
  trust_report: TrustReport;
  changelog: string;
  created_at: string;
}

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export const SAMPLE_UA_YAML = `name: code-reviewer-skill
version: 1.0.0
type: skill
description: Reviews pull requests for TypeScript strictness, security boundaries, and missing tests.
author: kdesk-core
license: MIT
tags:
  - code-review
  - typescript
  - security
capabilities:
  - read_files
  - git
permissions:
  paths:
    - src/**
    - tests/**
  network_hosts: []
  shell: false
dependencies: []
targets_hint:
  - claude-code
  - opencode
  - cursor`;

export const SAMPLE_INSTRUCTIONS = `# Code Reviewer Skill

## Purpose
Review code diffs carefully for correctness, type safety, sandbox compliance, and missing test coverage.

## Guidelines
- Flag unvalidated external inputs and path traversal risks.
- Verify every public function has concise documentation.
- Check that new features include Vitest unit tests.`;

const LOCAL_SEED_ITEMS: Array<{ item: CatalogItem; versions: ItemVersion[] }> =
  SEED_DEFINITIONS.map((seed, idx) => {
    const m = seed.definition.manifest;
    const hash = '7fe1c3f98b500122ca9dd8ee2ecc8dfb4527b8768c987a544c693106e7f43a9a';
    return {
      item: {
        id: `local-${idx + 1}`,
        name: m.name,
        type: m.type,
        description: m.description,
        author_name: m.author,
        visibility: 'public',
        status: 'approved',
        latest_version: m.version,
        trust_score: seed.trustScore,
        platforms: m.targets_hint ?? ['claude-code', 'opencode', 'cursor'],
        tags: m.tags,
        updated_at: '2026-12-01T00:00:00Z',
      },
      versions: [
        {
          id: `ver-${idx + 1}`,
          version: m.version,
          manifest: m,
          instructions: seed.definition.instructions,
          assets: seed.definition.assets,
          content_hash: hash,
          trust_score: seed.trustScore,
          trust_report: {
            score: seed.trustScore,
            criticalFailed: false,
            canPublish: true,
            contentHash: hash,
            signed: false,
            checks: [
              {
                id: 'path-sandboxing',
                label: 'Path sandboxing & symlink isolation',
                severity: 'critical',
                passed: true,
                scoreImpact: 0,
                details: 'All declared paths stay within the sandbox root',
                findings: [],
              },
              {
                id: 'dangerous-commands',
                label: 'Dangerous shell & execution patterns',
                severity: 'critical',
                passed: true,
                scoreImpact: 0,
                details: 'No destructive or remote-piped shell patterns found',
                findings: [],
              },
              {
                id: 'credential-access',
                label: 'Credential & secret exposure scan',
                severity: 'critical',
                passed: true,
                scoreImpact: 0,
                details: 'No credential files or secret token reads detected',
                findings: [],
              },
              {
                id: 'publisher-signature',
                label: 'Publisher signature',
                severity: 'info',
                passed: false,
                scoreImpact: -5,
                details: 'Unsigned bundle (optional publisher signature not provided)',
                findings: [],
              },
            ],
          },
          changelog: seed.changelog,
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
    };
  });

export async function fetchPlatforms(): Promise<PlatformInfo[]> {
  try {
    const res = await fetch(`${API_URL}/v1/platforms`);
    if (res.ok) {
      const json = (await res.json()) as { platforms: PlatformInfo[] };
      return json.platforms;
    }
  } catch {
    // Fallback to isomorphic @kdesk/core registry when API is offline
  }
  return defaultRegistry.listPlatforms();
}

export async function fetchItems(filters: {
  q?: string;
  type?: string;
  platform?: string;
  tag?: string;
  minTrust?: number;
}): Promise<{ items: CatalogItem[]; total: number; source: 'api' | 'local' }> {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.type && filters.type !== 'all') params.set('type', filters.type);
  if (filters.platform && filters.platform !== 'all') params.set('platform', filters.platform);
  if (filters.tag) params.set('tag', filters.tag);
  if (typeof filters.minTrust === 'number' && filters.minTrust > 0) {
    params.set('minTrust', String(filters.minTrust));
  }

  try {
    const res = await fetch(`${API_URL}/v1/items?${params.toString()}`);
    if (res.ok) {
      const json = (await res.json()) as { items: CatalogItem[]; total: number };
      return { ...json, source: 'api' };
    }
  } catch {
    // Fallback to local seed items
  }

  let list = LOCAL_SEED_ITEMS.map((e) => e.item);
  if (filters.q) {
    const q = filters.q.toLowerCase();
    list = list.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  if (filters.type && filters.type !== 'all') {
    list = list.filter((i) => i.type === filters.type);
  }
  if (filters.platform && filters.platform !== 'all') {
    list = list.filter((i) => i.platforms.includes(filters.platform!));
  }
  if (filters.tag) {
    list = list.filter((i) => i.tags.includes(filters.tag!));
  }
  if (typeof filters.minTrust === 'number') {
    list = list.filter((i) => i.trust_score >= filters.minTrust!);
  }

  return { items: list, total: list.length, source: 'local' };
}

export async function fetchItemDetail(
  name: string
): Promise<{ item: CatalogItem; versions: ItemVersion[] } | null> {
  try {
    const res = await fetch(`${API_URL}/v1/items/${encodeURIComponent(name)}`);
    if (res.ok) {
      return (await res.json()) as { item: CatalogItem; versions: ItemVersion[] };
    }
  } catch {
    // Fallback to local seed
  }
  const found = LOCAL_SEED_ITEMS.find((e) => e.item.name === name);
  return found ?? null;
}

export async function convertBundleClient(input: {
  uaYaml: string;
  instructions: string;
  target: string;
}): Promise<{
  ok: boolean;
  output?: ConvertOutput;
  errors?: string[];
}> {
  const validated = validateInMemoryBundle({
    uaYaml: input.uaYaml,
    instructions: input.instructions,
  });

  if (!validated.valid || !validated.manifest) {
    return {
      ok: false,
      errors: validated.issues.map((i) => `${i.path}: ${i.message}`),
    };
  }

  try {
    const output = defaultRegistry.convert(
      {
        manifest: validated.manifest,
        instructions: input.instructions,
        assets: [],
      },
      input.target
    );
    return { ok: true, output };
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : 'Conversion failed'],
    };
  }
}

export async function verifyBundleClient(input: {
  uaYaml: string;
  instructions: string;
}): Promise<{
  valid: boolean;
  doctor?: DoctorReport;
  trust?: TrustReport;
  issues: Array<{ path: string; message: string; severity: string }>;
}> {
  const validated = validateInMemoryBundle({
    uaYaml: input.uaYaml,
    instructions: input.instructions,
  });
  if (!validated.valid || !validated.manifest) {
    return {
      valid: false,
      issues: validated.issues,
    };
  }

  const def = {
    manifest: validated.manifest,
    instructions: input.instructions,
    assets: [],
  };
  const doctor = runDoctor(def);
  const trust = await runTrustChecks(def, { rawYaml: input.uaYaml });

  return {
    valid: doctor.healthy && !trust.criticalFailed,
    doctor,
    trust,
    issues: [...validated.issues, ...doctor.issues],
  };
}

export function importPlatformFilesClient(
  files: Array<{ path: string; content: string }>,
  platform?: string
) {
  return defaultRegistry.importFromFiles(files, platform);
}

export interface DraftItem {
  id: string;
  name: string;
  ua_yaml: string;
  instructions: string;
  updated_at: string;
}

const LOCAL_DRAFTS_KEY = 'kdesk_editor_drafts';

export async function saveDraftApi(
  input: { name: string; uaYaml: string; instructions: string },
  accessToken?: string
): Promise<{ ok: boolean; draft: DraftItem; source: 'api' | 'local' }> {
  if (accessToken) {
    try {
      const res = await fetch(`${API_URL}/v1/drafts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name: input.name,
          uaYaml: input.uaYaml,
          instructions: input.instructions,
          assets: [],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { draft: DraftItem };
        return { ok: true, draft: json.draft, source: 'api' };
      }
    } catch {
      // Fall back to localStorage draft if API is unreachable
    }
  }

  const existing = JSON.parse(localStorage.getItem(LOCAL_DRAFTS_KEY) ?? '[]') as DraftItem[];
  const now = new Date().toISOString();
  const nextDraft: DraftItem = {
    id: `local-${input.name}`,
    name: input.name,
    ua_yaml: input.uaYaml,
    instructions: input.instructions,
    updated_at: now,
  };
  const filtered = existing.filter((d) => d.name !== input.name);
  localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify([nextDraft, ...filtered]));
  return { ok: true, draft: nextDraft, source: 'local' };
}

export async function listDraftsApi(accessToken?: string): Promise<DraftItem[]> {
  if (accessToken) {
    try {
      const res = await fetch(`${API_URL}/v1/drafts`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { drafts: DraftItem[] };
        return json.drafts;
      }
    } catch {
      // Fallback
    }
  }
  return JSON.parse(localStorage.getItem(LOCAL_DRAFTS_KEY) ?? '[]') as DraftItem[];
}

export async function publishItemApi(
  input: {
    uaYaml: string;
    instructions: string;
    changelog: string;
    visibility: 'public' | 'private';
    orgSlug?: string;
  },
  accessToken: string
): Promise<
  | { ok: true; item: CatalogItem; version: ItemVersion }
  | { ok: false; status: number; message: string }
> {
  try {
    const res = await fetch(`${API_URL}/v1/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        uaYaml: input.uaYaml,
        instructions: input.instructions,
        assets: [],
        changelog: input.changelog,
        visibility: input.visibility,
        orgSlug: input.orgSlug || undefined,
      }),
    });

    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: (json.message as string | undefined) ?? (json.error as string | undefined) ?? 'Publish failed',
      };
    }

    return { ok: true, item: json.item as CatalogItem, version: json.version as ItemVersion };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : 'Unable to reach API server',
    };
  }
}
