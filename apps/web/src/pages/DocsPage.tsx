import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';

export function DocsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <Badge variant="indigo">Documentation</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">KDesk-Catalog Docs</h1>
        <p className="mt-2 text-sm text-[#111111]/75">
          Universal Agent (UA) format specification, adapter architecture, trust verification, CLI, and REST API.
        </p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">1. The UA (Universal Agent) Format</h2>
        <p className="text-sm text-[#111111]/75">
          Every portable agent or skill is a directory containing <code>ua.yaml</code>,{' '}
          <code>instructions.md</code>, and an optional <code>assets/</code> folder.
        </p>
        <pre className="overflow-auto rounded-xl bg-[#111111] p-4 font-mono text-xs text-[#FAFAFC]">
{`my-skill/
  ua.yaml          # metadata, capabilities, permissions, dependencies
  instructions.md  # agent or skill markdown prompt body
  assets/          # optional checklists, templates, references`}
        </pre>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">2. Adapter System</h2>
        <p className="text-sm text-[#111111]/75">
          Adapters implement <code>detect</code>, <code>toPlatform</code>, and{' '}
          <code>fromPlatform</code> inside <code>@kdesk/core</code>. Unsupported runtime
          constraints are surfaced transparently as <code>lossyWarnings</code>.
        </p>
        <pre className="overflow-auto rounded-xl bg-[#111111] p-4 font-mono text-xs text-[#FAFAFC]">
{`interface Adapter {
  id: string;
  label: string;
  status: 'stable' | 'beta' | 'planned';
  detect(files: InputFile[]): boolean;
  toPlatform(ua: UADefinition): ConvertOutput;
  fromPlatform(files: InputFile[]): UADefinition;
}`}
        </pre>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">3. CLI Reference</h2>
        <pre className="overflow-auto rounded-xl bg-[#111111] p-4 font-mono text-xs text-[#FAFAFC]">
{`kdesk init [dir]                              # scaffold a UA folder
kdesk validate [path] [--json]                # schema + doctor diagnostics
kdesk trust [path] [--json]                   # trust score (0-100) + SHA-256
kdesk convert <path> --to <platform> [--dry-run]
kdesk search <query> [--type] [--platform]
kdesk install <name>[@ver] --platform <p> [--dry-run]
kdesk publish [path] [--visibility public|private] [--org <slug>]`}
        </pre>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-bold">4. REST API (/v1)</h2>
        <ul className="space-y-1.5 font-mono text-xs text-[#111111]/85" role="list">
          <li>POST /v1/validate — schema + doctor diagnostics</li>
          <li>POST /v1/trust — trust checks + SHA-256 hash + 0–100 score</li>
          <li>POST /v1/convert — convert UA bundle to target platform</li>
          <li>POST /v1/import — auto-detect &amp; convert platform files to UA</li>
          <li>GET /v1/platforms — supported &amp; planned platform list</li>
          <li>GET /v1/items — full-text search &amp; filtering</li>
          <li>GET /v1/items/:name &amp; /v1/items/:name/versions/:ver</li>
          <li>POST /v1/items — publish immutable semver version (auth + trust gated)</li>
          <li>GET /v1/openapi.json — OpenAPI 3.1 spec generated from Zod</li>
        </ul>
      </Card>
    </div>
  );
}
