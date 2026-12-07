import { Command } from 'commander';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  defaultRegistry,
  runDoctor,
  runTrustChecks,
  type DoctorReport,
  type LossyWarning,
  type OutputFile,
  type TrustReport,
  type UADefinition,
} from '@kdesk/core';
import { assertSafePathWithinRoot, loadUABundleFromDir } from '@kdesk/core/node';

const DEFAULT_API_URL = process.env.KDESK_API_URL ?? 'http://localhost:3001';

export type FetchLike = typeof fetch;

export interface ValidateCommandOutput {
  valid: boolean;
  path: string;
  name?: string;
  version?: string;
  type?: 'agent' | 'skill';
  fileCount: number;
  totalBytes: number;
  doctor?: DoctorReport;
  issues: Array<{
    code: string;
    path: string;
    message: string;
    severity: 'error' | 'warning';
  }>;
}

export async function runValidate(targetPath: string): Promise<ValidateCommandOutput> {
  const result = await loadUABundleFromDir(targetPath);
  const doctor = result.definition ? runDoctor(result.definition) : undefined;
  const combinedIssues = [...result.issues, ...(doctor ? doctor.issues : [])];
  const valid = result.valid && (doctor ? doctor.healthy : false);

  return {
    valid,
    path: result.rootDir,
    name: result.manifest?.name,
    version: result.manifest?.version,
    type: result.manifest?.type,
    fileCount: result.fileCount,
    totalBytes: result.totalBytes,
    doctor,
    issues: combinedIssues,
  };
}

export interface TrustCommandOutput {
  ok: boolean;
  path: string;
  name?: string;
  version?: string;
  report?: TrustReport;
  error?: string;
}

export async function runTrust(targetPath: string): Promise<TrustCommandOutput> {
  const result = await loadUABundleFromDir(targetPath);
  if (!result.definition) {
    return {
      ok: false,
      path: result.rootDir,
      error: result.issues.map((i) => `${i.path}: ${i.message}`).join('; '),
    };
  }

  const report = await runTrustChecks(result.definition, {
    sandboxIssues: result.issues,
  });

  return {
    ok: !report.criticalFailed,
    path: result.rootDir,
    name: result.definition.manifest.name,
    version: result.definition.manifest.version,
    report,
  };
}

export async function runInit(targetDir: string, options: { name?: string; type?: string }) {
  const resolved = path.resolve(targetDir);
  const folderName =
    path.basename(resolved).toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'my-skill';
  const name = options.name ?? folderName;
  const type = options.type === 'agent' ? 'agent' : 'skill';

  await fs.mkdir(path.join(resolved, 'assets'), { recursive: true });

  const uaYaml = `name: ${name}
version: 0.1.0
type: ${type}
description: Describe what this ${type} does and when to use it.
author: your-handle
license: MIT
tags:
  - productivity
capabilities:
  - read_files
permissions:
  paths:
    - src/**
  network_hosts: []
  shell: false
dependencies: []
targets_hint:
  - claude-code
  - cursor
  - opencode
`;

  const instructions = `# ${name}

Provide clear, deterministic instructions for the ${type}.
`;

  await fs.writeFile(path.join(resolved, 'ua.yaml'), uaYaml, 'utf8');
  await fs.writeFile(path.join(resolved, 'instructions.md'), instructions, 'utf8');

  return {
    initialized: true,
    path: resolved,
    files: ['ua.yaml', 'instructions.md', 'assets/'],
  };
}

export interface ConvertCommandOutput {
  ok: boolean;
  platform: string;
  dryRun: boolean;
  outDir: string;
  files: OutputFile[];
  lossyWarnings: LossyWarning[];
  error?: string;
}

export async function runConvert(
  targetPath: string,
  options: { to: string; out?: string; dryRun?: boolean }
): Promise<ConvertCommandOutput> {
  const outDir = path.resolve(options.out ?? '.');
  const loaded = await loadUABundleFromDir(targetPath);

  if (!loaded.valid || !loaded.definition) {
    return {
      ok: false,
      platform: options.to,
      dryRun: Boolean(options.dryRun),
      outDir,
      files: [],
      lossyWarnings: [],
      error: loaded.issues.map((i) => `${i.path}: ${i.message}`).join('; '),
    };
  }

  const converted = defaultRegistry.convert(loaded.definition, options.to);

  if (!options.dryRun) {
    await fs.mkdir(outDir, { recursive: true });
    for (const file of converted.files) {
      const safeDest = await assertSafePathWithinRoot(outDir, file.path);
      await fs.mkdir(path.dirname(safeDest), { recursive: true });
      await fs.writeFile(safeDest, file.content, 'utf8');
    }
  }

  return {
    ok: true,
    platform: converted.platform,
    dryRun: Boolean(options.dryRun),
    outDir,
    files: converted.files,
    lossyWarnings: converted.lossyWarnings,
  };
}

export interface SearchCommandOutput {
  ok: boolean;
  query: string;
  total: number;
  items: Array<{
    name: string;
    type: string;
    latest_version: string;
    trust_score: number;
    description: string;
    platforms: string[];
  }>;
  error?: string;
}

export async function runSearch(
  query: string,
  options: {
    type?: string;
    platform?: string;
    minTrust?: number;
    apiUrl?: string;
    fetchFn?: FetchLike;
  } = {}
): Promise<SearchCommandOutput> {
  const apiUrl = options.apiUrl ?? DEFAULT_API_URL;
  const fetchImpl = options.fetchFn ?? fetch;

  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (options.type) params.set('type', options.type);
  if (options.platform) params.set('platform', options.platform);
  if (typeof options.minTrust === 'number') params.set('minTrust', String(options.minTrust));

  try {
    const res = await fetchImpl(`${apiUrl}/v1/items?${params.toString()}`);
    if (!res.ok) {
      return {
        ok: false,
        query,
        total: 0,
        items: [],
        error: `API returned HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as {
      items: SearchCommandOutput['items'];
      total: number;
    };
    return {
      ok: true,
      query,
      total: json.total,
      items: json.items,
    };
  } catch (err) {
    return {
      ok: false,
      query,
      total: 0,
      items: [],
      error: err instanceof Error ? err.message : 'Search request failed',
    };
  }
}

export interface InstallCommandOutput {
  ok: boolean;
  name: string;
  version?: string;
  platform: string;
  dryRun: boolean;
  outDir: string;
  files: OutputFile[];
  lossyWarnings: LossyWarning[];
  error?: string;
}

export async function runInstall(
  spec: string,
  options: {
    platform: string;
    out?: string;
    dryRun?: boolean;
    apiUrl?: string;
    token?: string;
    fetchFn?: FetchLike;
  }
): Promise<InstallCommandOutput> {
  const [name, requestedVer] = spec.split('@');
  const outDir = path.resolve(options.out ?? '.');
  const apiUrl = options.apiUrl ?? DEFAULT_API_URL;
  const fetchImpl = options.fetchFn ?? fetch;

  if (!name) {
    return {
      ok: false,
      name: spec,
      platform: options.platform,
      dryRun: Boolean(options.dryRun),
      outDir,
      files: [],
      lossyWarnings: [],
      error: 'Invalid package spec. Use <name>[@version]',
    };
  }

  try {
    const headers: Record<string, string> = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    const endpoint = requestedVer
      ? `${apiUrl}/v1/items/${encodeURIComponent(name)}/versions/${encodeURIComponent(requestedVer)}`
      : `${apiUrl}/v1/items/${encodeURIComponent(name)}`;

    const res = await fetchImpl(endpoint, { headers });
    if (!res.ok) {
      return {
        ok: false,
        name,
        version: requestedVer,
        platform: options.platform,
        dryRun: Boolean(options.dryRun),
        outDir,
        files: [],
        lossyWarnings: [],
        error: `Package "${spec}" not found (HTTP ${res.status})`,
      };
    }

    const json = (await res.json()) as {
      item: { name: string; latest_version: string };
      version?: {
        version: string;
        manifest: UADefinition['manifest'];
        instructions: string;
        assets: UADefinition['assets'];
      };
      versions?: Array<{
        version: string;
        manifest: UADefinition['manifest'];
        instructions: string;
        assets: UADefinition['assets'];
      }>;
    };

    const verObj = json.version ?? json.versions?.[0];
    if (!verObj) {
      return {
        ok: false,
        name,
        platform: options.platform,
        dryRun: Boolean(options.dryRun),
        outDir,
        files: [],
        lossyWarnings: [],
        error: 'No published version payload returned by API',
      };
    }

    const uaDef: UADefinition = {
      manifest: verObj.manifest,
      instructions: verObj.instructions,
      assets: verObj.assets ?? [],
    };

    const converted = defaultRegistry.convert(uaDef, options.platform);

    if (!options.dryRun) {
      await fs.mkdir(outDir, { recursive: true });
      for (const file of converted.files) {
        const safeDest = await assertSafePathWithinRoot(outDir, file.path);
        await fs.mkdir(path.dirname(safeDest), { recursive: true });
        await fs.writeFile(safeDest, file.content, 'utf8');
      }

      // Record download telemetry
      await fetchImpl(`${apiUrl}/v1/items/${encodeURIComponent(name)}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          version: verObj.version,
          platform: options.platform,
        }),
      }).catch(() => undefined);
    }

    return {
      ok: true,
      name,
      version: verObj.version,
      platform: options.platform,
      dryRun: Boolean(options.dryRun),
      outDir,
      files: converted.files,
      lossyWarnings: converted.lossyWarnings,
    };
  } catch (err) {
    return {
      ok: false,
      name,
      version: requestedVer,
      platform: options.platform,
      dryRun: Boolean(options.dryRun),
      outDir,
      files: [],
      lossyWarnings: [],
      error: err instanceof Error ? err.message : 'Install failed',
    };
  }
}

export interface PublishCommandOutput {
  ok: boolean;
  name?: string;
  version?: string;
  trustScore?: number;
  contentHash?: string;
  error?: string;
}

export async function runPublish(
  targetPath: string,
  options: {
    token?: string;
    apiUrl?: string;
    changelog?: string;
    visibility?: 'public' | 'private';
    orgSlug?: string;
    fetchFn?: FetchLike;
  } = {}
): Promise<PublishCommandOutput> {
  const token = options.token ?? process.env.KDESK_TOKEN;
  if (!token) {
    return {
      ok: false,
      error: 'Authentication required. Pass --token <jwt> or set KDESK_TOKEN.',
    };
  }

  const loaded = await loadUABundleFromDir(targetPath);
  if (!loaded.valid || !loaded.definition) {
    return {
      ok: false,
      error: loaded.issues.map((i) => `${i.path}: ${i.message}`).join('; '),
    };
  }

  const doctor = runDoctor(loaded.definition);
  if (!doctor.healthy) {
    return {
      ok: false,
      error: `Doctor failed: ${doctor.issues.map((i) => i.message).join('; ')}`,
    };
  }

  const trust = await runTrustChecks(loaded.definition, {
    sandboxIssues: loaded.issues,
  });
  if (trust.criticalFailed) {
    return {
      ok: false,
      trustScore: trust.score,
      error: 'Critical trust check failed; publishing blocked.',
    };
  }

  const apiUrl = options.apiUrl ?? DEFAULT_API_URL;
  const fetchImpl = options.fetchFn ?? fetch;

  const uaYaml = await fs.readFile(path.join(loaded.rootDir, 'ua.yaml'), 'utf8');
  const res = await fetchImpl(`${apiUrl}/v1/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      uaYaml,
      instructions: loaded.definition.instructions,
      assets: loaded.definition.assets.map((a) => ({
        path: a.path,
        content: a.content,
      })),
      changelog: options.changelog ?? 'Published via kdesk CLI',
      visibility: options.visibility ?? 'public',
      orgSlug: options.orgSlug,
    }),
  });

  const json = (await res.json()) as {
    item?: { name: string; latest_version: string; trust_score: number };
    version?: { content_hash: string };
    message?: string;
    error?: string;
  };

  if (!res.ok || !json.item) {
    return {
      ok: false,
      error: json.message ?? json.error ?? `Publish failed (HTTP ${res.status})`,
    };
  }

  return {
    ok: true,
    name: json.item.name,
    version: json.item.latest_version,
    trustScore: json.item.trust_score,
    contentHash: json.version?.content_hash ?? trust.contentHash,
  };
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name('kdesk')
    .description(
      'KDesk-Catalog CLI — Universal trust and compatibility layer for AI coding agents & skills'
    )
    .version('0.1.0');

  program
    .command('init [dir]')
    .description('Scaffold a UA definition folder')
    .option('--name <name>', 'Package slug name')
    .option('--type <type>', 'Definition type (agent | skill)', 'skill')
    .option('--json', 'Output JSON')
    .action(async (dir = '.', opts: { name?: string; type?: string; json?: boolean }) => {
      const res = await runInit(dir, opts);
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Initialized UA bundle at ${res.path}`);
        console.log(`Created: ${res.files.join(', ')}`);
      }
    });

  program
    .command('validate [path]')
    .description('Validate a UA definition folder against schema, bundle limits, and doctor')
    .option('--json', 'Output JSON')
    .action(async (targetPath = '.', opts: { json?: boolean }) => {
      const output = await runValidate(targetPath);

      if (opts.json) {
        console.log(JSON.stringify(output, null, 2));
      } else if (output.valid) {
        console.log(
          `PASS: ${output.name}@${output.version} (${output.type}) — ${output.fileCount} files, ${output.totalBytes} bytes`
        );
        for (const issue of output.issues) {
          console.log(`  [${issue.severity.toUpperCase()}] ${issue.path}: ${issue.message}`);
        }
      } else {
        console.error(`FAIL: ${output.path}`);
        for (const issue of output.issues) {
          console.error(
            `  [${issue.severity.toUpperCase()}] ${issue.path} (${issue.code}): ${issue.message}`
          );
        }
      }

      if (!output.valid) {
        process.exitCode = 1;
      }
    });

  program
    .command('trust [path]')
    .description('Run trust checks, compute SHA-256 content hash, and output 0-100 Trust Score')
    .option('--json', 'Output JSON')
    .action(async (targetPath = '.', opts: { json?: boolean }) => {
      const res = await runTrust(targetPath);
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else if (!res.report) {
        console.error(`FAIL: ${res.error}`);
      } else {
        const { score, canPublish, contentHash, checks } = res.report;
        console.log(
          `TRUST SCORE: ${score}/100 (${canPublish ? 'PUBLISH ALLOWED' : 'PUBLISH BLOCKED'})`
        );
        console.log(`Bundle: ${res.name}@${res.version}`);
        console.log(`SHA-256: ${contentHash}`);
        for (const check of checks) {
          const icon = check.passed
            ? 'PASS'
            : check.severity === 'critical'
            ? 'CRIT'
            : 'WARN';
          console.log(`  [${icon}] ${check.label}: ${check.details}`);
          for (const f of check.findings) {
            console.log(`         -> ${f}`);
          }
        }
      }

      if (!res.ok) {
        process.exitCode = 1;
      }
    });

  program
    .command('convert <path>')
    .description('Convert a UA definition folder to a target AI platform format')
    .requiredOption('--to <platform>', 'Target platform id (e.g. claude-code, opencode, cursor)')
    .option('--out <dir>', 'Output directory (defaults to current working directory)', '.')
    .option('--dry-run', 'Preview converted files without writing to disk', false)
    .option('--json', 'Output JSON')
    .action(
      async (
        targetPath: string,
        opts: { to: string; out?: string; dryRun?: boolean; json?: boolean }
      ) => {
        const res = await runConvert(targetPath, opts);
        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else if (!res.ok) {
          console.error(`FAIL: ${res.error}`);
        } else {
          console.log(
            `${res.dryRun ? '[DRY RUN] ' : ''}Converted to ${res.platform} (${res.files.length} files):`
          );
          for (const f of res.files) {
            console.log(`  - ${f.path}`);
          }
          if (res.lossyWarnings.length > 0) {
            console.log('Lossy warnings:');
            for (const w of res.lossyWarnings) {
              console.log(`  [WARN] ${w.feature}: ${w.message}`);
            }
          }
        }
        if (!res.ok) {
          process.exitCode = 1;
        }
      }
    );

  program
    .command('search <query>')
    .description('Search the KDesk-Catalog registry')
    .option('--type <type>', 'Filter by agent or skill')
    .option('--platform <platform>', 'Filter by target platform')
    .option('--min-trust <score>', 'Minimum trust score')
    .option('--api-url <url>', 'Catalog API base URL')
    .option('--json', 'Output JSON')
    .action(
      async (
        query: string,
        opts: {
          type?: string;
          platform?: string;
          minTrust?: string;
          apiUrl?: string;
          json?: boolean;
        }
      ) => {
        const res = await runSearch(query, {
          type: opts.type,
          platform: opts.platform,
          minTrust: opts.minTrust ? Number(opts.minTrust) : undefined,
          apiUrl: opts.apiUrl,
        });

        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else if (!res.ok) {
          console.error(`FAIL: ${res.error}`);
        } else if (res.items.length === 0) {
          console.log('No matching items found.');
        } else {
          for (const item of res.items) {
            console.log(
              `${item.name}@${item.latest_version} [${item.type}] (Trust ${item.trust_score}/100) — ${item.description}`
            );
          }
        }
        if (!res.ok) process.exitCode = 1;
      }
    );

  program
    .command('install <spec>')
    .description('Fetch a catalog item and write converted platform files to disk')
    .requiredOption('--platform <p>', 'Target platform id')
    .option('--out <dir>', 'Target workspace root', '.')
    .option('--dry-run', 'Preview files without writing to disk', false)
    .option('--api-url <url>', 'Catalog API base URL')
    .option('--token <token>', 'Bearer auth token for private items')
    .option('--json', 'Output JSON')
    .action(
      async (
        spec: string,
        opts: {
          platform: string;
          out?: string;
          dryRun?: boolean;
          apiUrl?: string;
          token?: string;
          json?: boolean;
        }
      ) => {
        const res = await runInstall(spec, opts);
        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else if (!res.ok) {
          console.error(`FAIL: ${res.error}`);
        } else {
          console.log(
            `${res.dryRun ? '[DRY RUN] ' : ''}Installed ${res.name}@${res.version} for ${res.platform}:`
          );
          for (const f of res.files) {
            console.log(`  - ${f.path}`);
          }
        }
        if (!res.ok) process.exitCode = 1;
      }
    );

  program
    .command('publish [path]')
    .description('Verify and publish a UA bundle to the catalog (requires auth token)')
    .option('--changelog <text>', 'Release changelog')
    .option('--visibility <vis>', 'public or private', 'public')
    .option('--org <slug>', 'Organisation slug')
    .option('--api-url <url>', 'Catalog API base URL')
    .option('--token <token>', 'Bearer auth token (or KDESK_TOKEN)')
    .option('--json', 'Output JSON')
    .action(
      async (
        targetPath = '.',
        opts: {
          changelog?: string;
          visibility?: 'public' | 'private';
          org?: string;
          apiUrl?: string;
          token?: string;
          json?: boolean;
        }
      ) => {
        const res = await runPublish(targetPath, {
          changelog: opts.changelog,
          visibility: opts.visibility,
          orgSlug: opts.org,
          apiUrl: opts.apiUrl,
          token: opts.token,
        });
        if (opts.json) {
          console.log(JSON.stringify(res, null, 2));
        } else if (!res.ok) {
          console.error(`FAIL: ${res.error}`);
        } else {
          console.log(
            `PUBLISHED: ${res.name}@${res.version} (Trust ${res.trustScore}/100, SHA-256: ${res.contentHash})`
          );
        }
        if (!res.ok) process.exitCode = 1;
      }
    );

  return program;
}
