# KDesk-Catalog

A universal trust and compatibility layer for AI coding agents and skills. Define an agent or skill once in the **UA (Universal Agent)** format, convert it across AI platforms, run **Doctor & Trust** verification, and publish immutable semver versions to a searchable, policy-governed catalog.

## Monorepo Structure

```text
packages/
  core/       # @kdesk/core — UA Zod schema, safe YAML parser, path sandbox, 6 adapters, doctor & trust checks, 22 seed definitions
  cli/        # @kdesk/cli — `kdesk` CLI (init, validate, trust, convert, search, install, publish)
apps/
  api/        # @kdesk/api — Fastify REST API (/v1) + Zod-generated OpenAPI 3.1 + Supabase/InMemory stores
  web/        # @kdesk/web — React + Vite + Tailwind + Framer Motion web application
supabase/
  migrations/ # 0001_initial_schema.sql (tables, tsvector FTS, immutability trigger, RLS policies)
  seed.sql    # 22 example catalog definitions
examples/
  code-reviewer-skill/ # Sample UA bundle
```

## Implemented Platform Adapters

- **Claude Code** (`claude-code`, `stable`) — `.claude/skills/<name>/SKILL.md` / `.claude/agents/<name>.md`
- **OpenCode** (`opencode`, `stable`) — `.opencode/skill/<name>/SKILL.md` / `.opencode/agent/<name>.md`
- **Cursor** (`cursor`, `stable`) — `.cursor/rules/<name>.mdc`
- **Windsurf** (`windsurf`, `stable`) — `.windsurf/rules/<name>.md`
- **OpenAI Codex** (`codex`, `stable`) — `AGENTS.md`
- **Antigravity** (`antigravity`, `stable`) — `.agent/skills/<name>/SKILL.md` / `.agent/agents/<name>.md`
- Plus `beta` / `planned` registry entries (`copilot`, `cline`, `aider`, `roo-code`, `continue`, `zed`) ready to extend.

## Local Development

```bash
pnpm install
pnpm -r build
pnpm -r test
```

Run the API and Web app locally:

```bash
# Terminal 1: Fastify API (defaults to InMemory store with 22 seeded definitions)
pnpm --filter @kdesk/api dev

# Terminal 2: React Web App
pnpm --filter @kdesk/web dev
```

## CLI Quick Reference

```bash
node packages/cli/dist/bin.js init ./my-skill --type skill
node packages/cli/dist/bin.js validate examples/code-reviewer-skill
node packages/cli/dist/bin.js trust examples/code-reviewer-skill
node packages/cli/dist/bin.js convert examples/code-reviewer-skill --to cursor --dry-run
node packages/cli/dist/bin.js search typescript
node packages/cli/dist/bin.js install code-reviewer-skill@1.0.0 --platform claude-code --dry-run
node packages/cli/dist/bin.js publish ./my-skill --token "$KDESK_TOKEN"
```

Every CLI command supports `--json`.

## Supabase Setup

1. Create a new Supabase project.
2. Copy `.env.example` to `.env` and populate `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
3. Run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) in the Supabase SQL Editor to create all tables, `search_tsv`, the `item_versions` immutability trigger, storage bucket, and Row Level Security policies.
4. Run [`supabase/seed.sql`](supabase/seed.sql) to seed the 22 catalog definitions.
5. In **Authentication → Providers**, enable **GitHub** OAuth and set your site redirect URL (`http://localhost:5173` for dev).

## Railway Deployment (`@kdesk/api`)

1. Connect the repository to Railway. Railway automatically detects [`railway.toml`](railway.toml) and [`apps/api/Dockerfile`](apps/api/Dockerfile).
2. Set environment variables in Railway:
   - `PORT=3001`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CORS_ORIGIN` (comma-separated frontend origins, e.g. `https://your-app.vercel.app`)
   - `RATE_LIMIT_MAX=100`
3. Deploy — Railway verifies readiness on `GET /health`.

## Security Safeguards

- Path sandboxing & `fs.realpath` symlink-escape checks on every disk read/write (`@kdesk/core/node`).
- Strict `yaml` core schema parsing with `customTags: []` and AST tag inspection (`!!js/function` rejected).
- Bundle size & file count limits (`BUNDLE_LIMITS`) + zero-write `--dry-run` mode on `convert` and `install`.
- Critical trust checks block publishing on dangerous shell commands, credential reads, or sandbox violations.
- Fastify CORS allow-list, `@fastify/rate-limit`, Zod input validation on all `/v1` routes, and RLS enabled on every Supabase table.
