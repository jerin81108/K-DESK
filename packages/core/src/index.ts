export {
  CAPABILITIES,
  SEMVER_REGEX,
  KEBAB_SLUG_REGEX,
  DEPENDENCY_REGEX,
  BUNDLE_LIMITS,
  SafePathStringSchema,
  PermissionsSchema,
  UAManifestSchema,
  isSafeRelativePath,
  type Capability,
  type UAManifest,
  type UAPermissions,
  type UABundleFile,
  type UADefinition,
  type ValidationIssue,
  type ValidationResult,
} from './schema/ua.js';

export {
  parseUAYaml,
  validateUAManifestObject,
  validateInMemoryBundle,
} from './parser/yaml.js';

export type {
  Adapter,
  AdapterStatus,
  ConvertOutput,
  InputFile,
  LossyWarning,
  OutputFile,
  PlatformInfo,
} from './adapters/types.js';

export { claudeCodeAdapter } from './adapters/claudeCode.js';
export { opencodeAdapter } from './adapters/opencode.js';
export { cursorAdapter } from './adapters/cursor.js';
export { windsurfAdapter } from './adapters/windsurf.js';
export { codexAdapter } from './adapters/codex.js';
export { antigravityAdapter } from './adapters/antigravity.js';
export { AdapterRegistry, defaultRegistry } from './adapters/registry.js';
export { parseFrontmatter, formatFrontmatter } from './adapters/shared.js';

export {
  runDoctor,
  type DoctorCheck,
  type DoctorOptions,
  type DoctorReport,
} from './verify/doctor.js';

export {
  computeBundleSha256,
  runTrustChecks,
  type TrustCheckOptions,
  type TrustCheckResult,
  type TrustReport,
  type TrustSeverity,
} from './verify/trust.js';

export {
  SEED_DEFINITIONS,
  type SeedCatalogEntry,
} from './seed/catalogSeed.js';
