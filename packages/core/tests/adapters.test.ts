import { describe, expect, it } from 'vitest';
import {
  UAManifestSchema,
  antigravityAdapter,
  claudeCodeAdapter,
  codexAdapter,
  cursorAdapter,
  defaultRegistry,
  opencodeAdapter,
  windsurfAdapter,
  type UADefinition,
} from '../src/index.js';

const SAMPLE_SKILL: UADefinition = {
  manifest: {
    name: 'pr-security-audit',
    version: '1.2.0',
    type: 'skill',
    description: 'Audits TypeScript pull requests for injection risks, secrets, and missing tests.',
    author: 'kdesk-team',
    license: 'MIT',
    tags: ['security', 'typescript'],
    capabilities: ['read_files', 'write_files', 'run_shell', 'network'],
    permissions: {
      paths: ['src/**', 'tests/**'],
      network_hosts: ['api.github.com'],
      shell: true,
    },
    dependencies: ['lint-rules@^1.0.0'],
    targets_hint: ['claude-code', 'opencode', 'cursor'],
  },
  instructions:
    '# PR Security Audit\n\n1. Inspect diff for unsafe shell calls.\n2. Verify Zod validation on all inputs.',
  assets: [
    {
      path: 'assets/checklist.md',
      content: '- [ ] Check path sandboxing\n- [ ] Check YAML schema',
      sizeBytes: 51,
    },
  ],
};

describe('@kdesk/core adapter registry & conversions', () => {
  it('registers all 6 stable adapters plus beta/planned platforms', () => {
    const adapters = defaultRegistry.listAdapters();
    expect(adapters.map((a) => a.id)).toEqual([
      'claude-code',
      'opencode',
      'cursor',
      'windsurf',
      'codex',
      'antigravity',
    ]);

    const platforms = defaultRegistry.listPlatforms();
    expect(platforms.some((p) => p.id === 'claude-code' && p.status === 'stable')).toBe(true);
    expect(platforms.some((p) => p.id === 'windsurf' && p.status === 'stable')).toBe(true);
    expect(platforms.some((p) => p.id === 'aider' && p.status === 'planned')).toBe(true);
  });

  it('converts UA to claude-code (snapshot + lossy warnings + round-trip)', () => {
    const out = defaultRegistry.convert(SAMPLE_SKILL, 'claude-code');
    expect(out.platform).toBe('claude-code');
    expect(out.files).toMatchSnapshot();
    expect(out.lossyWarnings.map((w) => w.code)).toEqual([
      'LOSSY_NETWORK_HOSTS',
      'LOSSY_PATH_SCOPING',
      'LOSSY_DEPENDENCIES',
    ]);

    expect(claudeCodeAdapter.detect(out.files)).toBe(true);
    const reimported = claudeCodeAdapter.fromPlatform(out.files);
    const parsed = UAManifestSchema.safeParse(reimported.manifest);
    expect(parsed.success).toBe(true);
    expect(reimported.manifest.name).toBe('pr-security-audit');
    expect(reimported.manifest.capabilities).toContain('run_shell');
    expect(reimported.assets).toHaveLength(1);
  });

  it('converts UA to opencode (snapshot + lossy warnings + round-trip)', () => {
    const out = defaultRegistry.convert(SAMPLE_SKILL, 'opencode');
    expect(out.platform).toBe('opencode');
    expect(out.files).toMatchSnapshot();
    expect(out.lossyWarnings.map((w) => w.code)).toEqual([
      'LOSSY_NETWORK_HOSTS',
      'LOSSY_PATH_SCOPING',
      'LOSSY_DEPENDENCIES',
    ]);

    expect(opencodeAdapter.detect(out.files)).toBe(true);
    const reimported = opencodeAdapter.fromPlatform(out.files);
    const parsed = UAManifestSchema.safeParse(reimported.manifest);
    expect(parsed.success).toBe(true);
    expect(reimported.manifest.name).toBe('pr-security-audit');
    expect(reimported.manifest.permissions.shell).toBe(true);
  });

  it('converts UA to cursor .mdc (snapshot + lossy warnings + round-trip)', () => {
    const out = defaultRegistry.convert(SAMPLE_SKILL, 'cursor');
    expect(out.platform).toBe('cursor');
    expect(out.files).toMatchSnapshot();

    // Cursor cannot enforce write_files, run_shell, network, shell permission, network_hosts, dependencies
    expect(out.lossyWarnings.map((w) => w.code)).toEqual([
      'UNSUPPORTED_CAPABILITY',
      'UNSUPPORTED_CAPABILITY',
      'UNSUPPORTED_CAPABILITY',
      'LOSSY_SHELL_PERMISSION',
      'LOSSY_NETWORK_HOSTS',
      'LOSSY_DEPENDENCIES',
    ]);

    expect(cursorAdapter.detect(out.files)).toBe(true);
    const reimported = cursorAdapter.fromPlatform(out.files);
    const parsed = UAManifestSchema.safeParse(reimported.manifest);
    expect(parsed.success).toBe(true);
    expect(reimported.manifest.name).toBe('pr-security-audit');
    expect(reimported.manifest.permissions.paths).toEqual(['src/**', 'tests/**']);
  });

  it('auto-detects and imports via registry.importFromFiles', () => {
    const cursorFiles = defaultRegistry.convert(SAMPLE_SKILL, 'cursor').files;
    const imported = defaultRegistry.importFromFiles(cursorFiles);
    expect(imported.detectedPlatform).toBe('cursor');
    expect(imported.definition.manifest.name).toBe('pr-security-audit');
  });

  it('converts UA to windsurf, codex, and antigravity with snapshots & round-trip', () => {
    const ws = defaultRegistry.convert(SAMPLE_SKILL, 'windsurf');
    expect(ws.files).toMatchSnapshot();
    expect(windsurfAdapter.detect(ws.files)).toBe(true);
    const wsRe = windsurfAdapter.fromPlatform(ws.files);
    expect(UAManifestSchema.safeParse(wsRe.manifest).success).toBe(true);

    const cx = defaultRegistry.convert(SAMPLE_SKILL, 'codex');
    expect(cx.files).toMatchSnapshot();
    expect(codexAdapter.detect(cx.files)).toBe(true);
    const cxRe = codexAdapter.fromPlatform(cx.files);
    expect(UAManifestSchema.safeParse(cxRe.manifest).success).toBe(true);
    expect(cxRe.manifest.name).toBe('pr-security-audit');

    const ag = defaultRegistry.convert(SAMPLE_SKILL, 'antigravity');
    expect(ag.files).toMatchSnapshot();
    expect(antigravityAdapter.detect(ag.files)).toBe(true);
    const agRe = antigravityAdapter.fromPlatform(ag.files);
    expect(UAManifestSchema.safeParse(agRe.manifest).success).toBe(true);
    expect(agRe.manifest.capabilities).toContain('run_shell');
  });

  it('throws on unknown platform id', () => {
    expect(() => defaultRegistry.convert(SAMPLE_SKILL, 'unknown-tool')).toThrow(
      /Unknown or unimplemented platform/
    );
  });
});
