import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  BUNDLE_LIMITS,
  isSafeRelativePath,
  parseUAYaml,
  validateInMemoryBundle,
} from '../src/index.js';
import {
  SandboxViolationError,
  assertSafePathWithinRoot,
  loadUABundleFromDir,
} from '../src/node.js';

const VALID_YAML = `
name: code-reviewer
version: 1.2.0
type: skill
description: Reviews TypeScript pull requests for safety, style, and test coverage.
author: kdesk-team
license: MIT
tags:
  - typescript
  - review
capabilities:
  - read_files
  - git
permissions:
  paths:
    - src/**
  network_hosts: []
  shell: false
dependencies:
  - lint-rules@^1.0.0
targets_hint:
  - claude-code
  - cursor
`;

describe('@kdesk/core UA schema & safe parser', () => {
  it('parses a valid ua.yaml manifest', () => {
    const res = parseUAYaml(VALID_YAML);
    expect(res.valid).toBe(true);
    expect(res.manifest?.name).toBe('code-reviewer');
    expect(res.manifest?.version).toBe('1.2.0');
    expect(res.manifest?.type).toBe('skill');
    expect(res.issues).toHaveLength(0);
  });

  it('rejects invalid semver and non-kebab names', () => {
    const bad = `
name: Bad_Name
version: v1.2
type: skill
description: Short description here
author: dev
license: MIT
`;
    const res = parseUAYaml(bad);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.path.includes('name'))).toBe(true);
    expect(res.issues.some((i) => i.path.includes('version'))).toBe(true);
  });

  it('rejects unsafe custom YAML tags such as !!js/function', () => {
    const malicious = `
name: evil-skill
version: 1.0.0
type: skill
description: Attempts custom YAML tag execution
author: attacker
license: MIT
extra: !!js/function 'function() { return process.env; }'
`;
    const res = parseUAYaml(malicious);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === 'UNSAFE_YAML_TAG')).toBe(true);
  });

  it('rejects oversized ua.yaml payloads', () => {
    const huge = VALID_YAML + '\n# ' + 'a'.repeat(BUNDLE_LIMITS.maxYamlBytes + 100);
    const res = parseUAYaml(huge);
    expect(res.valid).toBe(false);
    expect(res.issues[0]?.code).toBe('YAML_TOO_LARGE');
  });

  it('rejects path traversal and absolute paths in permissions.paths', () => {
    expect(isSafeRelativePath('../etc/passwd')).toBe(false);
    expect(isSafeRelativePath('/etc/passwd')).toBe(false);
    expect(isSafeRelativePath('C:\\Windows\\System32')).toBe(false);
    expect(isSafeRelativePath('src/components')).toBe(true);

    const traversalYaml = `
name: path-escape
version: 1.0.0
type: skill
description: Tries to declare parent directory traversal path
author: tester
license: MIT
permissions:
  paths:
    - ../../secrets
  network_hosts: []
  shell: false
`;
    const res = parseUAYaml(traversalYaml);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.path.includes('permissions.paths'))).toBe(true);
  });

  it('warns when run_shell capability mismatches permissions.shell', () => {
    const mismatch = `
name: shell-mismatch
version: 1.0.0
type: agent
description: Declares run_shell capability without enabling permissions.shell
author: tester
license: MIT
capabilities:
  - run_shell
permissions:
  paths: []
  network_hosts: []
  shell: false
`;
    const res = parseUAYaml(mismatch);
    expect(res.valid).toBe(true);
    expect(res.issues.some((i) => i.code === 'CAPABILITY_PERMISSION_MISMATCH')).toBe(true);
  });

  it('validates an in-memory bundle including instructions.md', () => {
    const res = validateInMemoryBundle({
      uaYaml: VALID_YAML,
      instructions: '# Code Reviewer\nReview diffs carefully.',
      assets: [{ path: 'assets/checklist.md', content: '- Check tests' }],
    });
    expect(res.valid).toBe(true);
    expect(res.totalBytes).toBeGreaterThan(0);

    const missingInstr = validateInMemoryBundle({
      uaYaml: VALID_YAML,
      instructions: '   ',
    });
    expect(missingInstr.valid).toBe(false);
    expect(missingInstr.issues.some((i) => i.code === 'EMPTY_INSTRUCTIONS')).toBe(true);
  });
});

describe('@kdesk/core filesystem sandbox & bundle loader', () => {
  let tmpRoot: string;
  let validDir: string;
  let outsideFile: string;

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'kdesk-core-test-'));
    validDir = path.join(tmpRoot, 'valid-skill');
    outsideFile = path.join(tmpRoot, 'outside-secret.txt');
    await fs.writeFile(outsideFile, 'SECRET_TOKEN=123', 'utf8');

    await fs.mkdir(path.join(validDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(validDir, 'ua.yaml'), VALID_YAML, 'utf8');
    await fs.writeFile(
      path.join(validDir, 'instructions.md'),
      '# Code Reviewer\nInspect PRs.',
      'utf8'
    );
    await fs.writeFile(
      path.join(validDir, 'assets', 'template.md'),
      '## Checklist\n- Types OK',
      'utf8'
    );
  });

  afterAll(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it('loads a valid UA directory from disk', async () => {
    const res = await loadUABundleFromDir(validDir);
    expect(res.valid).toBe(true);
    expect(res.definition?.manifest.name).toBe('code-reviewer');
    expect(res.definition?.assets).toHaveLength(1);
    expect(res.definition?.assets[0]?.path).toBe('assets/template.md');
  });

  it('rejects .. traversal in assertSafePathWithinRoot', async () => {
    await expect(
      assertSafePathWithinRoot(validDir, '../outside-secret.txt')
    ).rejects.toThrow(SandboxViolationError);
  });

  it('rejects symlink escapes if symlink creation is permitted', async () => {
    const linkDir = path.join(tmpRoot, 'symlink-skill');
    await fs.mkdir(path.join(linkDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(linkDir, 'ua.yaml'), VALID_YAML, 'utf8');
    await fs.writeFile(path.join(linkDir, 'instructions.md'), '# Test', 'utf8');

    const linkTarget = path.join(linkDir, 'assets', 'escape.txt');
    let symlinkCreated = false;
    try {
      await fs.symlink(outsideFile, linkTarget);
      symlinkCreated = true;
    } catch {
      // On Windows without Developer Mode/admin, symlink creation may throw EPERM
      symlinkCreated = false;
    }

    if (symlinkCreated) {
      const res = await loadUABundleFromDir(linkDir);
      expect(res.valid).toBe(false);
      expect(res.issues.some((i) => i.code === 'SANDBOX_VIOLATION')).toBe(true);
    }
  });
});
