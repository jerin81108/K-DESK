import fs from 'node:fs/promises';
import path from 'node:path';
import {
  BUNDLE_LIMITS,
  isSafeRelativePath,
  type UABundleFile,
  type UADefinition,
  type ValidationIssue,
  type ValidationResult,
} from '../schema/ua.js';
import { parseUAYaml } from './yaml.js';

export class SandboxViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SandboxViolationError';
  }
}

/**
 * Resolves `targetPath` relative to `rootDir`, rejects `..` traversal,
 * rejects absolute escapes, and verifies via `fs.realpath` that no symlink
 * escapes outside `rootDir`.
 */
export async function assertSafePathWithinRoot(
  rootDir: string,
  targetRelativeOrChild: string
): Promise<string> {
  if (!isSafeRelativePath(targetRelativeOrChild)) {
    throw new SandboxViolationError(
      `Path "${targetRelativeOrChild}" violates relative path sandbox`
    );
  }

  const resolvedRoot = await fs.realpath(path.resolve(rootDir));
  const candidate = path.resolve(resolvedRoot, targetRelativeOrChild);

  const relFromResolved = path.relative(resolvedRoot, candidate);
  if (
    relFromResolved.startsWith('..') ||
    path.isAbsolute(relFromResolved)
  ) {
    throw new SandboxViolationError(
      `Path "${targetRelativeOrChild}" escapes root "${resolvedRoot}"`
    );
  }

  // Check symlink target via realpath if the path already exists
  try {
    const stat = await fs.lstat(candidate);
    if (stat.isSymbolicLink()) {
      const realTarget = await fs.realpath(candidate);
      const relReal = path.relative(resolvedRoot, realTarget);
      if (relReal.startsWith('..') || path.isAbsolute(relReal)) {
        throw new SandboxViolationError(
          `Symlink "${targetRelativeOrChild}" escapes sandbox root`
        );
      }
    } else {
      const realCandidate = await fs.realpath(candidate);
      const relReal = path.relative(resolvedRoot, realCandidate);
      if (relReal.startsWith('..') || path.isAbsolute(relReal)) {
        throw new SandboxViolationError(
          `Resolved path "${targetRelativeOrChild}" escapes sandbox root`
        );
      }
    }
  } catch (err) {
    if (err instanceof SandboxViolationError) throw err;
    // If file does not exist yet (e.g., dry-run or pre-write check), verify parent chain
    const parentReal = await fs.realpath(path.dirname(candidate)).catch(() => null);
    if (parentReal) {
      const relParent = path.relative(resolvedRoot, parentReal);
      if (relParent.startsWith('..') || path.isAbsolute(relParent)) {
        throw new SandboxViolationError(
          `Parent directory for "${targetRelativeOrChild}" escapes sandbox root`
        );
      }
    }
  }

  return candidate;
}

async function collectAssetsRecursively(
  rootDir: string,
  currentRelDir: string,
  collected: UABundleFile[],
  issues: ValidationIssue[],
  state: { totalBytes: number; fileCount: number }
): Promise<void> {
  const absDir = await assertSafePathWithinRoot(rootDir, currentRelDir);
  const entries = await fs.readdir(absDir, { withFileTypes: true });

  for (const entry of entries) {
    const relPath = path.posix.join(currentRelDir.replace(/\\/g, '/'), entry.name);
    if (state.fileCount >= BUNDLE_LIMITS.maxFiles) {
      issues.push({
        code: 'TOO_MANY_FILES',
        path: relPath,
        message: `Bundle exceeds maximum file count (${BUNDLE_LIMITS.maxFiles})`,
        severity: 'error',
      });
      return;
    }

    let safeAbs: string;
    try {
      safeAbs = await assertSafePathWithinRoot(rootDir, relPath);
    } catch (err) {
      issues.push({
        code: 'SANDBOX_VIOLATION',
        path: relPath,
        message: err instanceof Error ? err.message : 'Symlink or path escape detected',
        severity: 'error',
      });
      continue;
    }

    const stat = await fs.stat(safeAbs);
    if (stat.isDirectory()) {
      await collectAssetsRecursively(rootDir, relPath, collected, issues, state);
    } else if (stat.isFile()) {
      state.fileCount += 1;
      state.totalBytes += stat.size;
      if (stat.size > BUNDLE_LIMITS.maxFileBytes) {
        issues.push({
          code: 'FILE_TOO_LARGE',
          path: relPath,
          message: `Asset "${relPath}" exceeds ${BUNDLE_LIMITS.maxFileBytes} bytes`,
          severity: 'error',
        });
        continue;
      }
      if (state.totalBytes > BUNDLE_LIMITS.maxTotalBytes) {
        issues.push({
          code: 'BUNDLE_TOO_LARGE',
          path: '.',
          message: `Total bundle size exceeds ${BUNDLE_LIMITS.maxTotalBytes} bytes`,
          severity: 'error',
        });
        return;
      }
      const content = await fs.readFile(safeAbs, 'utf8');
      collected.push({
        path: relPath,
        content,
        sizeBytes: stat.size,
      });
    }
  }
}

export interface LoadedBundleResult extends ValidationResult {
  rootDir: string;
  definition?: UADefinition;
  totalBytes: number;
  fileCount: number;
}

/**
 * Loads and validates a UA definition directory from disk (`ua.yaml`, `instructions.md`, `assets/`).
 */
export async function loadUABundleFromDir(dirPath: string): Promise<LoadedBundleResult> {
  const resolvedRoot = path.resolve(dirPath);
  const issues: ValidationIssue[] = [];
  const state = { totalBytes: 0, fileCount: 0 };

  let rootStat;
  try {
    rootStat = await fs.stat(resolvedRoot);
  } catch {
    return {
      valid: false,
      rootDir: resolvedRoot,
      totalBytes: 0,
      fileCount: 0,
      issues: [
        {
          code: 'DIR_NOT_FOUND',
          path: resolvedRoot,
          message: `Directory does not exist: ${resolvedRoot}`,
          severity: 'error',
        },
      ],
    };
  }

  if (!rootStat.isDirectory()) {
    return {
      valid: false,
      rootDir: resolvedRoot,
      totalBytes: 0,
      fileCount: 0,
      issues: [
        {
          code: 'NOT_A_DIRECTORY',
          path: resolvedRoot,
          message: `Target path is not a directory: ${resolvedRoot}`,
          severity: 'error',
        },
      ],
    };
  }

  // 1. Load ua.yaml safely
  let rawYaml = '';
  try {
    const yamlPath = await assertSafePathWithinRoot(resolvedRoot, 'ua.yaml');
    const yamlStat = await fs.stat(yamlPath);
    state.fileCount += 1;
    state.totalBytes += yamlStat.size;
    rawYaml = await fs.readFile(yamlPath, 'utf8');
  } catch (err) {
    issues.push({
      code: err instanceof SandboxViolationError ? 'SANDBOX_VIOLATION' : 'MISSING_UA_YAML',
      path: 'ua.yaml',
      message:
        err instanceof SandboxViolationError
          ? err.message
          : 'Missing required file: ua.yaml',
      severity: 'error',
    });
  }

  const yamlResult = rawYaml ? parseUAYaml(rawYaml) : { valid: false, issues: [] };
  issues.push(...yamlResult.issues);

  // 2. Load instructions.md safely
  let instructions = '';
  try {
    const instrPath = await assertSafePathWithinRoot(resolvedRoot, 'instructions.md');
    const instrStat = await fs.stat(instrPath);
    state.fileCount += 1;
    state.totalBytes += instrStat.size;
    if (instrStat.size > BUNDLE_LIMITS.maxInstructionsBytes) {
      issues.push({
        code: 'INSTRUCTIONS_TOO_LARGE',
        path: 'instructions.md',
        message: `instructions.md exceeds ${BUNDLE_LIMITS.maxInstructionsBytes} bytes`,
        severity: 'error',
      });
    } else {
      instructions = await fs.readFile(instrPath, 'utf8');
      if (instructions.trim().length === 0) {
        issues.push({
          code: 'EMPTY_INSTRUCTIONS',
          path: 'instructions.md',
          message: 'instructions.md cannot be empty',
          severity: 'error',
        });
      }
    }
  } catch (err) {
    issues.push({
      code: err instanceof SandboxViolationError ? 'SANDBOX_VIOLATION' : 'MISSING_INSTRUCTIONS',
      path: 'instructions.md',
      message:
        err instanceof SandboxViolationError
          ? err.message
          : 'Missing required file: instructions.md',
      severity: 'error',
    });
  }

  // 3. Load optional assets/
  const assets: UABundleFile[] = [];
  try {
    const assetsAbs = await assertSafePathWithinRoot(resolvedRoot, 'assets');
    const assetsStat = await fs.stat(assetsAbs).catch(() => null);
    if (assetsStat && assetsStat.isDirectory()) {
      await collectAssetsRecursively(resolvedRoot, 'assets', assets, issues, state);
    }
  } catch (err) {
    issues.push({
      code: 'SANDBOX_VIOLATION',
      path: 'assets',
      message: err instanceof Error ? err.message : 'assets directory violates sandbox',
      severity: 'error',
    });
  }

  const hasError = issues.some((i) => i.severity === 'error');
  const valid = !hasError && yamlResult.valid && Boolean(yamlResult.manifest);

  return {
    valid,
    rootDir: resolvedRoot,
    manifest: yamlResult.manifest,
    definition:
      valid && yamlResult.manifest
        ? {
            manifest: yamlResult.manifest,
            instructions,
            assets,
          }
        : undefined,
    totalBytes: state.totalBytes,
    fileCount: state.fileCount,
    issues,
  };
}
