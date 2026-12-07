import { z } from 'zod';

export const CAPABILITIES = [
  'read_files',
  'write_files',
  'run_shell',
  'network',
  'git',
  'browser',
  'mcp',
  'env_read',
] as const;

export type Capability = (typeof CAPABILITIES)[number];

export const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export const KEBAB_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const DEPENDENCY_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*@[^\s]+$/;

/**
 * Checks that a declared relative path (e.g. inside permissions.paths or bundle files)
 * does not attempt traversal (`..`), absolute paths, drive letters, or null-byte injection.
 */
export function isSafeRelativePath(value: string): boolean {
  if (!value || value.includes('\0')) return false;
  if (value.startsWith('/') || value.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(value)) return false;

  const normalized = value.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '..') return false;
  }
  return true;
}

export const SafePathStringSchema = z
  .string()
  .min(1, 'Path cannot be empty')
  .max(256, 'Path exceeds 256 characters')
  .refine(isSafeRelativePath, {
    message: 'Path must be relative and cannot contain "..", leading slashes, or drive letters',
  });

export const PermissionsSchema = z
  .object({
    paths: z.array(SafePathStringSchema).max(50).default([]),
    network_hosts: z
      .array(
        z
          .string()
          .min(1)
          .max(253)
          .refine((h) => !/\s/.test(h), 'Host must not contain whitespace')
      )
      .max(50)
      .default([]),
    shell: z.boolean().default(false),
  })
  .strict();

export const UAManifestSchema = z
  .object({
    name: z
      .string()
      .min(2, 'Name must be at least 2 characters')
      .max(64, 'Name must be at most 64 characters')
      .regex(KEBAB_SLUG_REGEX, 'Name must be lowercase kebab-case (e.g. code-reviewer)'),
    version: z
      .string()
      .regex(SEMVER_REGEX, 'Version must be valid semver (e.g. 1.0.0)'),
    type: z.enum(['agent', 'skill']),
    description: z
      .string()
      .min(10, 'Description must be at least 10 characters')
      .max(500, 'Description must be at most 500 characters'),
    author: z
      .string()
      .min(1, 'Author is required')
      .max(100, 'Author must be at most 100 characters'),
    license: z
      .string()
      .min(1, 'License is required')
      .max(40, 'License must be at most 40 characters'),
    tags: z.array(z.string().min(1).max(32)).max(15).default([]),
    capabilities: z.array(z.enum(CAPABILITIES)).max(16).default([]),
    permissions: PermissionsSchema.default({
      paths: [],
      network_hosts: [],
      shell: false,
    }),
    dependencies: z
      .array(
        z
          .string()
          .regex(DEPENDENCY_REGEX, 'Dependency must use format "name@range" (e.g. git-helper@^1.0.0)')
      )
      .max(30)
      .default([]),
    targets_hint: z.array(z.string().min(1).max(40)).max(20).optional(),
    signature: z.string().max(512).optional(),
  })
  .strict();

export type UAManifest = z.infer<typeof UAManifestSchema>;
export type UAPermissions = z.infer<typeof PermissionsSchema>;

export interface UABundleFile {
  path: string; // normalized relative path using forward slashes
  content: string;
  sizeBytes: number;
}

export interface UADefinition {
  manifest: UAManifest;
  instructions: string;
  assets: UABundleFile[];
}

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  manifest?: UAManifest;
  issues: ValidationIssue[];
}

export const BUNDLE_LIMITS = {
  maxYamlBytes: 64 * 1024, // 64 KB
  maxInstructionsBytes: 256 * 1024, // 256 KB
  maxFileBytes: 512 * 1024, // 512 KB per file
  maxTotalBytes: 2 * 1024 * 1024, // 2 MB total bundle
  maxFiles: 50,
} as const;
