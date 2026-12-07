import { defaultRegistry, type AdapterRegistry } from '../adapters/registry.js';
import {
  BUNDLE_LIMITS,
  UAManifestSchema,
  type UADefinition,
  type ValidationIssue,
} from '../schema/ua.js';

export interface DoctorCheck {
  id: string;
  label: string;
  passed: boolean;
  severity: 'error' | 'warning';
  message: string;
}

export interface DoctorOptions {
  /** Optional map of known package names -> available versions for broken-ref checks */
  knownPackages?: Record<string, string[]>;
  /** Optional adjacency list of package dependencies for cycle detection */
  dependencyGraph?: Record<string, string[]>;
  /** Target platform IDs to check capability compatibility (defaults to manifest.targets_hint) */
  targetPlatforms?: string[];
  registry?: AdapterRegistry;
}

export interface DoctorReport {
  healthy: boolean;
  checks: DoctorCheck[];
  issues: ValidationIssue[];
}

function parseDepName(depSpec: string): string {
  const idx = depSpec.indexOf('@');
  return idx === -1 ? depSpec : depSpec.slice(0, idx);
}

function findDependencyCycle(
  rootName: string,
  rootDeps: string[],
  graph: Record<string, string[]>
): string[] | null {
  const fullGraph: Record<string, string[]> = {
    ...graph,
    [rootName]: rootDeps.map(parseDepName),
  };

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function dfs(node: string): string[] | null {
    if (visiting.has(node)) {
      const start = stack.indexOf(node);
      return [...stack.slice(start), node];
    }
    if (visited.has(node)) return null;

    visiting.add(node);
    stack.push(node);

    const neighbors = fullGraph[node] ?? [];
    for (const next of neighbors) {
      const cycle = dfs(next);
      if (cycle) return cycle;
    }

    stack.pop();
    visiting.delete(node);
    visited.add(node);
    return null;
  }

  return dfs(rootName);
}

/**
 * Runs compatibility and health diagnostics (`doctor`) on a UA definition.
 */
export function runDoctor(
  ua: UADefinition,
  options: DoctorOptions = {}
): DoctorReport {
  const checks: DoctorCheck[] = [];
  const issues: ValidationIssue[] = [];
  const registry = options.registry ?? defaultRegistry;

  // 1. Schema validity & missing fields
  const parsed = UAManifestSchema.safeParse(ua.manifest);
  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        code: 'SCHEMA_INVALID',
        path: `ua.yaml.${err.path.join('.')}`,
        message: err.message,
        severity: 'error',
      });
    }
    checks.push({
      id: 'schema-validity',
      label: 'Schema validity',
      passed: false,
      severity: 'error',
      message: `Schema validation failed with ${parsed.error.issues.length} issue(s)`,
    });
  } else {
    checks.push({
      id: 'schema-validity',
      label: 'Schema validity',
      passed: true,
      severity: 'error',
      message: 'ua.yaml matches UA schema',
    });
  }

  // 2. Instructions presence & size limits
  const encoder = new TextEncoder();
  const instrBytes = encoder.encode(ua.instructions ?? '').byteLength;
  let totalBytes = instrBytes;
  const oversizedFiles: string[] = [];

  if (!ua.instructions || ua.instructions.trim().length === 0) {
    issues.push({
      code: 'MISSING_INSTRUCTIONS',
      path: 'instructions.md',
      message: 'instructions.md is missing or empty',
      severity: 'error',
    });
  }
  if (instrBytes > BUNDLE_LIMITS.maxInstructionsBytes) {
    oversizedFiles.push(`instructions.md (${instrBytes} bytes)`);
  }

  for (const asset of ua.assets) {
    const size = asset.sizeBytes || encoder.encode(asset.content).byteLength;
    totalBytes += size;
    if (size > BUNDLE_LIMITS.maxFileBytes) {
      oversizedFiles.push(`${asset.path} (${size} bytes)`);
    }
  }

  if (oversizedFiles.length > 0 || totalBytes > BUNDLE_LIMITS.maxTotalBytes) {
    const msg =
      oversizedFiles.length > 0
        ? `Oversized file(s): ${oversizedFiles.join(', ')}`
        : `Total bundle size (${totalBytes} bytes) exceeds ${BUNDLE_LIMITS.maxTotalBytes} bytes`;
    issues.push({
      code: 'OVERSIZED_FILES',
      path: '.',
      message: msg,
      severity: 'error',
    });
    checks.push({
      id: 'bundle-size',
      label: 'Bundle & file size limits',
      passed: false,
      severity: 'error',
      message: msg,
    });
  } else {
    checks.push({
      id: 'bundle-size',
      label: 'Bundle & file size limits',
      passed: true,
      severity: 'error',
      message: `${ua.assets.length + 2} files within size limits (${totalBytes} bytes content)`,
    });
  }

  // 3. Broken dependency references
  const brokenDeps: string[] = [];
  if (options.knownPackages) {
    for (const dep of ua.manifest.dependencies) {
      const depName = parseDepName(dep);
      if (!options.knownPackages[depName] || options.knownPackages[depName].length === 0) {
        brokenDeps.push(dep);
      }
    }
  }

  if (brokenDeps.length > 0) {
    const msg = `Broken dependency reference(s): ${brokenDeps.join(', ')}`;
    issues.push({
      code: 'BROKEN_DEPENDENCY',
      path: 'ua.yaml.dependencies',
      message: msg,
      severity: 'error',
    });
    checks.push({
      id: 'dependency-refs',
      label: 'Dependency references',
      passed: false,
      severity: 'error',
      message: msg,
    });
  } else {
    checks.push({
      id: 'dependency-refs',
      label: 'Dependency references',
      passed: true,
      severity: 'error',
      message:
        ua.manifest.dependencies.length === 0
          ? 'No external dependencies declared'
          : `All ${ua.manifest.dependencies.length} dependency reference(s) resolved`,
    });
  }

  // 4. Dependency cycle detection
  const cycle = findDependencyCycle(
    ua.manifest.name,
    ua.manifest.dependencies,
    options.dependencyGraph ?? {}
  );
  if (cycle) {
    const msg = `Dependency cycle detected: ${cycle.join(' -> ')}`;
    issues.push({
      code: 'DEPENDENCY_CYCLE',
      path: 'ua.yaml.dependencies',
      message: msg,
      severity: 'error',
    });
    checks.push({
      id: 'dependency-cycles',
      label: 'Dependency cycle check',
      passed: false,
      severity: 'error',
      message: msg,
    });
  } else {
    checks.push({
      id: 'dependency-cycles',
      label: 'Dependency cycle check',
      passed: true,
      severity: 'error',
      message: 'No dependency cycles detected',
    });
  }

  // 5. Unsupported capabilities per target platform
  const targets = options.targetPlatforms ?? ua.manifest.targets_hint ?? [];
  const unsupportedMessages: string[] = [];

  for (const targetId of targets) {
    const adapter = registry.get(targetId);
    if (!adapter) {
      unsupportedMessages.push(`Unknown or planned target "${targetId}"`);
      continue;
    }
    const unsupportedCaps = ua.manifest.capabilities.filter(
      (cap) => !adapter.supportedCapabilities.includes(cap)
    );
    if (unsupportedCaps.length > 0) {
      unsupportedMessages.push(
        `${targetId} cannot enforce: ${unsupportedCaps.join(', ')}`
      );
    }
  }

  if (unsupportedMessages.length > 0) {
    const msg = unsupportedMessages.join('; ');
    issues.push({
      code: 'UNSUPPORTED_TARGET_CAPABILITIES',
      path: 'ua.yaml.targets_hint',
      message: msg,
      severity: 'warning',
    });
    checks.push({
      id: 'target-capabilities',
      label: 'Target capability compatibility',
      passed: false,
      severity: 'warning',
      message: msg,
    });
  } else {
    checks.push({
      id: 'target-capabilities',
      label: 'Target capability compatibility',
      passed: true,
      severity: 'warning',
      message:
        targets.length > 0
          ? `Compatible with target(s): ${targets.join(', ')}`
          : 'No target hints specified',
    });
  }

  const healthy = !issues.some((i) => i.severity === 'error');
  return { healthy, checks, issues };
}
