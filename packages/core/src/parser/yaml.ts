import { parseDocument, visit, isNode } from 'yaml';
import {
  BUNDLE_LIMITS,
  UAManifestSchema,
  type UAManifest,
  type ValidationIssue,
  type ValidationResult,
} from '../schema/ua.js';

const CORE_YAML_TAGS = new Set([
  'tag:yaml.org,2002:str',
  'tag:yaml.org,2002:int',
  'tag:yaml.org,2002:float',
  'tag:yaml.org,2002:bool',
  'tag:yaml.org,2002:null',
  'tag:yaml.org,2002:seq',
  'tag:yaml.org,2002:map',
]);

/**
 * Safely parses a `ua.yaml` string with:
 * - Size limit enforcement (default 64 KB)
 * - Strict core schema (no custom tags, no code execution)
 * - Alias expansion cap
 * - Zod validation against `UAManifestSchema`
 */
export function parseUAYaml(
  rawYaml: string,
  maxBytes: number = BUNDLE_LIMITS.maxYamlBytes
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (typeof rawYaml !== 'string' || rawYaml.trim().length === 0) {
    return {
      valid: false,
      issues: [
        {
          code: 'EMPTY_YAML',
          path: 'ua.yaml',
          message: 'ua.yaml is empty',
          severity: 'error',
        },
      ],
    };
  }

  const byteLen = new TextEncoder().encode(rawYaml).byteLength;
  if (byteLen > maxBytes) {
    return {
      valid: false,
      issues: [
        {
          code: 'YAML_TOO_LARGE',
          path: 'ua.yaml',
          message: `ua.yaml exceeds maximum allowed size (${byteLen} > ${maxBytes} bytes)`,
          severity: 'error',
        },
      ],
    };
  }

  const doc = parseDocument(rawYaml, {
    schema: 'core',
    customTags: [],
    strict: true,
  });

  // Check AST and warnings for any custom or unresolved YAML tags (e.g. !!js/function, !custom)
  let hasUnsafeTag = doc.warnings.some((w) => /tag/i.test(w.message));
  visit(doc, (_key, node) => {
    if (isNode(node) && node.tag && !CORE_YAML_TAGS.has(node.tag)) {
      hasUnsafeTag = true;
    }
  });

  if (hasUnsafeTag) {
    return {
      valid: false,
      issues: [
        {
          code: 'UNSAFE_YAML_TAG',
          path: 'ua.yaml',
          message: 'Custom YAML tags (such as !!js/function or !tag) are forbidden for security reasons',
          severity: 'error',
        },
      ],
    };
  }

  if (doc.errors.length > 0) {
    for (const err of doc.errors) {
      issues.push({
        code: 'YAML_SYNTAX_ERROR',
        path: 'ua.yaml',
        message: err.message,
        severity: 'error',
      });
    }
    return { valid: false, issues };
  }

  const rawObj: unknown = doc.toJS({ maxAliasCount: 15 });
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {
      valid: false,
      issues: [
        {
          code: 'INVALID_YAML_ROOT',
          path: 'ua.yaml',
          message: 'ua.yaml root must be a YAML mapping/object',
          severity: 'error',
        },
      ],
    };
  }

  return validateUAManifestObject(rawObj);
}

/**
 * Validates a plain JS object against `UAManifestSchema`.
 */
export function validateUAManifestObject(rawObj: unknown): ValidationResult {
  const parsed = UAManifestSchema.safeParse(rawObj);
  if (!parsed.success) {
    const issues: ValidationIssue[] = parsed.error.issues.map((issue) => ({
      code: 'SCHEMA_VALIDATION_ERROR',
      path: issue.path.length > 0 ? `ua.yaml.${issue.path.join('.')}` : 'ua.yaml',
      message: issue.message,
      severity: 'error',
    }));
    return { valid: false, issues };
  }

  const manifest: UAManifest = parsed.data;
  const issues: ValidationIssue[] = [];

  // Consistency check: run_shell capability vs permissions.shell
  if (manifest.capabilities.includes('run_shell') && !manifest.permissions.shell) {
    issues.push({
      code: 'CAPABILITY_PERMISSION_MISMATCH',
      path: 'ua.yaml.permissions.shell',
      message: 'Capability "run_shell" is declared, but permissions.shell is false',
      severity: 'warning',
    });
  }

  if (manifest.permissions.shell && !manifest.capabilities.includes('run_shell')) {
    issues.push({
      code: 'PERMISSION_CAPABILITY_MISMATCH',
      path: 'ua.yaml.capabilities',
      message: 'permissions.shell is true, but "run_shell" is not listed in capabilities',
      severity: 'warning',
    });
  }

  return {
    valid: true,
    manifest,
    issues,
  };
}

/**
 * Validates an in-memory UA bundle (manifest YAML + instructions markdown + optional assets).
 */
export function validateInMemoryBundle(input: {
  uaYaml: string;
  instructions: string;
  assets?: Array<{ path: string; content: string }>;
}): ValidationResult & { totalBytes: number } {
  const yamlResult = parseUAYaml(input.uaYaml);
  const issues: ValidationIssue[] = [...yamlResult.issues];
  const encoder = new TextEncoder();

  const instrBytes = encoder.encode(input.instructions ?? '').byteLength;
  if (!input.instructions || input.instructions.trim().length === 0) {
    issues.push({
      code: 'EMPTY_INSTRUCTIONS',
      path: 'instructions.md',
      message: 'instructions.md is required and cannot be empty',
      severity: 'error',
    });
  } else if (instrBytes > BUNDLE_LIMITS.maxInstructionsBytes) {
    issues.push({
      code: 'INSTRUCTIONS_TOO_LARGE',
      path: 'instructions.md',
      message: `instructions.md exceeds ${BUNDLE_LIMITS.maxInstructionsBytes} bytes`,
      severity: 'error',
    });
  }

  let totalBytes = encoder.encode(input.uaYaml ?? '').byteLength + instrBytes;
  const assets = input.assets ?? [];
  if (assets.length + 2 > BUNDLE_LIMITS.maxFiles) {
    issues.push({
      code: 'TOO_MANY_FILES',
      path: 'assets',
      message: `Bundle exceeds maximum file limit of ${BUNDLE_LIMITS.maxFiles}`,
      severity: 'error',
    });
  }

  for (const asset of assets) {
    const size = encoder.encode(asset.content).byteLength;
    totalBytes += size;
    if (size > BUNDLE_LIMITS.maxFileBytes) {
      issues.push({
        code: 'ASSET_TOO_LARGE',
        path: asset.path,
        message: `File "${asset.path}" exceeds ${BUNDLE_LIMITS.maxFileBytes} bytes`,
        severity: 'error',
      });
    }
  }

  if (totalBytes > BUNDLE_LIMITS.maxTotalBytes) {
    issues.push({
      code: 'BUNDLE_TOO_LARGE',
      path: '.',
      message: `Total bundle size (${totalBytes} bytes) exceeds ${BUNDLE_LIMITS.maxTotalBytes} bytes`,
      severity: 'error',
    });
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    valid: !hasError && yamlResult.valid,
    manifest: yamlResult.manifest,
    issues,
    totalBytes,
  };
}
