-- Seed 22 public catalog definitions and initial immutable versions into Supabase Postgres
-- Run after 0001_initial_schema.sql

INSERT INTO public.items (name, type, description, author_name, visibility, status, latest_version, trust_score, platforms)
VALUES
  ('code-reviewer-skill', 'skill', 'Reviews pull requests for TypeScript strictness, security boundaries, and missing tests.', 'kdesk-core', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','cursor','windsurf','antigravity']),
  ('postgres-migration-agent', 'agent', 'Designs zero-downtime PostgreSQL migrations, indexes, and RLS policies with rollback notes.', 'data-guild', 'public', 'approved', '2.1.0', 95, ARRAY['claude-code','opencode','antigravity']),
  ('vitest-coverage-skill', 'skill', 'Generates targeted Vitest unit and integration tests for TypeScript modules.', 'qa-collective', 'public', 'approved', '1.3.0', 95, ARRAY['claude-code','opencode','codex','antigravity']),
  ('security-audit-agent', 'agent', 'Scans repositories for path traversal, unsafe YAML parsing, and secret exposure risks.', 'secops-lab', 'public', 'approved', '1.1.0', 95, ARRAY['claude-code','opencode','cursor','windsurf','codex','antigravity']),
  ('react-a11y-skill', 'skill', 'Audits React JSX components for ARIA landmarks, keyboard focus rings, and contrast.', 'ui-craft', 'public', 'approved', '1.0.2', 95, ARRAY['claude-code','cursor','windsurf']),
  ('openapi-sync-agent', 'agent', 'Keeps Fastify Zod schemas and generated OpenAPI 3.1 specifications aligned.', 'api-builders', 'public', 'approved', '1.4.0', 95, ARRAY['claude-code','opencode','codex']),
  ('git-commit-helper', 'skill', 'Drafts concise Conventional Commits messages from staged repository diffs.', 'kdesk-core', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','antigravity']),
  ('dockerfile-hardener', 'skill', 'Hardens Dockerfiles with multi-stage builds, non-root users, and pinned base digests.', 'infra-team', 'public', 'approved', '1.2.1', 95, ARRAY['claude-code','cursor','windsurf','codex']),
  ('tailwind-token-skill', 'skill', 'Enforces consistent Tailwind design tokens for spacing, typography, and colors.', 'design-sys', 'public', 'approved', '1.0.1', 95, ARRAY['cursor','windsurf','claude-code']),
  ('dependency-updater-agent', 'agent', 'Evaluates workspace package.json versions and flags breaking semver upgrades.', 'monorepo-ops', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','codex']),
  ('graphql-schema-skill', 'skill', 'Reviews GraphQL SDL types for pagination cursors, nullability, and N+1 dataloader hints.', 'api-builders', 'public', 'approved', '1.1.0', 95, ARRAY['claude-code','cursor','windsurf']),
  ('ci-pipeline-doctor', 'skill', 'Diagnoses flaky GitHub Actions workflows, pnpm caching, and workspace build order.', 'devops-guild', 'public', 'approved', '1.0.4', 95, ARRAY['claude-code','codex','antigravity']),
  ('terraform-plan-reviewer', 'agent', 'Reviews Terraform HCL changes for public S3 buckets, open security groups, and state locks.', 'cloud-guard', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','codex']),
  ('playwright-e2e-agent', 'agent', 'Authors resilient Playwright browser specs using role and label locators.', 'qa-collective', 'public', 'approved', '1.5.0', 95, ARRAY['claude-code','antigravity','opencode']),
  ('i18n-extractor-skill', 'skill', 'Identifies hardcoded UI copy and extracts typed translation keys cleanly.', 'ui-craft', 'public', 'approved', '1.0.0', 95, ARRAY['cursor','windsurf','claude-code']),
  ('sql-query-optimizer', 'skill', 'Analyzes PostgreSQL queries for sequential scans, missing GIN/btree indexes, and lock contention.', 'data-guild', 'public', 'approved', '1.2.0', 95, ARRAY['claude-code','opencode','cursor']),
  ('readme-generator-skill', 'skill', 'Generates concise developer READMEs grounded strictly in verified package scripts and env files.', 'docs-team', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','cursor','codex','antigravity']),
  ('pr-changelog-agent', 'agent', 'Summarizes merged commits into semver-grouped release notes.', 'kdesk-core', 'public', 'approved', '1.1.0', 95, ARRAY['claude-code','opencode','antigravity']),
  ('env-leak-scanner', 'skill', 'Checks staged diffs for accidental API keys, service role secrets, and private keys.', 'secops-lab', 'public', 'approved', '1.0.3', 95, ARRAY['claude-code','opencode','cursor','windsurf','codex','antigravity']),
  ('fastify-route-scaffold', 'skill', 'Scaffolds Zod-validated Fastify REST endpoints with typed errors and OpenAPI hooks.', 'api-builders', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','cursor']),
  ('zod-contract-skill', 'skill', 'Creates shared TypeScript + Zod runtime validation contracts across frontend and API.', 'kdesk-core', 'public', 'approved', '1.0.1', 95, ARRAY['claude-code','cursor','windsurf','antigravity']),
  ('monorepo-boundary-guard', 'agent', 'Enforces clean pnpm workspace dependency boundaries between core packages and apps.', 'monorepo-ops', 'public', 'approved', '1.0.0', 95, ARRAY['claude-code','opencode','codex','antigravity'])
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.item_versions (item_id, version, manifest, instructions, assets, content_hash, trust_score, trust_report, changelog)
SELECT
  i.id,
  i.latest_version,
  jsonb_build_object(
    'name', i.name,
    'version', i.latest_version,
    'type', i.type,
    'description', i.description,
    'author', i.author_name,
    'license', 'MIT',
    'tags', ARRAY[]::text[],
    'capabilities', ARRAY['read_files'],
    'permissions', jsonb_build_object('paths', ARRAY['src/**'], 'network_hosts', ARRAY[]::text[], 'shell', false),
    'dependencies', ARRAY[]::text[]
  ),
  '# ' || i.name || E'\n\n' || i.description,
  '[]'::jsonb,
  repeat('0', 64),
  i.trust_score,
  jsonb_build_object('score', i.trust_score, 'criticalFailed', false, 'canPublish', true, 'checks', '[]'::jsonb),
  'Seeded catalog release'
FROM public.items i
ON CONFLICT (item_id, version) DO NOTHING;
