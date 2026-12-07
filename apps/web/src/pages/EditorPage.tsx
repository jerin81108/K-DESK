import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { stringify } from 'yaml';
import { AlertCircle, CheckCircle2, FileUp, Save, Send } from 'lucide-react';
import {
  CAPABILITIES,
  validateInMemoryBundle,
  type Capability,
} from '@kdesk/core';
import {
  importPlatformFilesClient,
  listDraftsApi,
  SAMPLE_INSTRUCTIONS,
  saveDraftApi,
  type DraftItem,
} from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

const EDITOR_HANDOFF_KEY = 'kdesk_publish_handoff';

export function EditorPage() {
  const navigate = useNavigate();
  const { session } = useAuth();

  const [name, setName] = useState('my-custom-skill');
  const [version, setVersion] = useState('0.1.0');
  const [type, setType] = useState<'agent' | 'skill'>('skill');
  const [description, setDescription] = useState(
    'Reviews TypeScript files for safety, naming, and test coverage.'
  );
  const [author, setAuthor] = useState('developer');
  const [license, setLicense] = useState('MIT');
  const [tagsText, setTagsText] = useState('typescript, review');
  const [capabilities, setCapabilities] = useState<Capability[]>(['read_files']);
  const [pathsText, setPathsText] = useState('src/**');
  const [hostsText, setHostsText] = useState('');
  const [shell, setShell] = useState(false);
  const [depsText, setDepsText] = useState('');
  const [targetsText, setTargetsText] = useState('claude-code, opencode, cursor');
  const [instructions, setInstructions] = useState(SAMPLE_INSTRUCTIONS);

  const [importText, setImportText] = useState('');
  const [importFilename, setImportFilename] = useState('SKILL.md');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    listDraftsApi(session?.accessToken).then(setDrafts);
  }, [session?.accessToken]);

  const uaYaml = useMemo(() => {
    const splitCsv = (s: string) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

    const manifestObj: Record<string, unknown> = {
      name,
      version,
      type,
      description,
      author,
      license,
      tags: splitCsv(tagsText),
      capabilities,
      permissions: {
        paths: splitCsv(pathsText),
        network_hosts: splitCsv(hostsText),
        shell,
      },
      dependencies: splitCsv(depsText),
    };
    const hints = splitCsv(targetsText);
    if (hints.length > 0) manifestObj.targets_hint = hints;

    return stringify(manifestObj, { lineWidth: 100 });
  }, [
    author,
    capabilities,
    depsText,
    description,
    hostsText,
    license,
    name,
    pathsText,
    shell,
    tagsText,
    targetsText,
    type,
    version,
  ]);

  const validation = useMemo(
    () => validateInMemoryBundle({ uaYaml, instructions }),
    [uaYaml, instructions]
  );

  const fieldError = (key: string) =>
    validation.issues.find((i) => i.path.includes(key) && i.severity === 'error')?.message;

  const toggleCapability = (cap: Capability) => {
    setCapabilities((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]
    );
  };

  const applyImportedDefinition = (files: Array<{ path: string; content: string }>) => {
    try {
      const { detectedPlatform, definition } = importPlatformFilesClient(files);
      const m = definition.manifest;
      setName(m.name);
      setVersion(m.version);
      setType(m.type);
      setDescription(m.description);
      setAuthor(m.author);
      setLicense(m.license);
      setTagsText(m.tags.join(', '));
      setCapabilities(m.capabilities);
      setPathsText(m.permissions.paths.join(', '));
      setHostsText(m.permissions.network_hosts.join(', '));
      setShell(m.permissions.shell);
      setDepsText(m.dependencies.join(', '));
      setTargetsText((m.targets_hint ?? [detectedPlatform]).join(', '));
      setInstructions(definition.instructions);
      setImportNotice(`Auto-imported from "${detectedPlatform}" format into UA definition.`);
    } catch (err) {
      setImportNotice(
        `Import error: ${err instanceof Error ? err.message : 'Unrecognized config format'}`
      );
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files: Array<{ path: string; content: string }> = [];
    for (const f of Array.from(fileList)) {
      files.push({ path: f.name, content: await f.text() });
    }
    applyImportedDefinition(files);
  };

  const handleSaveDraft = async () => {
    const res = await saveDraftApi({ name, uaYaml, instructions }, session?.accessToken);
    setSaveMessage(
      res.source === 'api'
        ? 'Draft saved to Supabase.'
        : 'Draft saved locally (sign in to sync to Supabase).'
    );
    const updated = await listDraftsApi(session?.accessToken);
    setDrafts(updated);
    setTimeout(() => setSaveMessage(null), 2500);
  };

  const handleGoToPublish = () => {
    localStorage.setItem(
      EDITOR_HANDOFF_KEY,
      JSON.stringify({ uaYaml, instructions })
    );
    navigate('/publish');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">UA Definition Editor</h1>
          <p className="mt-1 text-sm text-[#111111]/70">
            Define an agent or skill in UA format, import existing platform configs, or save drafts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={handleSaveDraft}>
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </Button>
          <Button size="sm" onClick={handleGoToPublish} disabled={!validation.valid}>
            <Send className="h-3.5 w-3.5" />
            Continue to Publish
          </Button>
        </div>
      </div>

      {saveMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {saveMessage}
        </div>
      )}

      {/* Import Existing Platform Config */}
      <Card variant="lavender" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#2E2F8F]">
              Import Existing Config (SKILL.md, .mdc, OpenCode)
            </h2>
            <p className="text-xs text-[#111111]/70">
              Upload or paste a platform config to auto-convert it into portable UA format.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#111111] shadow-sm hover:bg-[#FAFAFC]">
            <FileUp className="h-3.5 w-3.5 text-[#4B4FBF]" />
            <span>Upload Config File</span>
            <input
              type="file"
              accept=".md,.mdc,.yaml,.yml,.json"
              multiple
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <Input
            value={importFilename}
            onChange={(e) => setImportFilename(e.target.value)}
            aria-label="Imported filename hint"
            placeholder="SKILL.md or .cursor/rules/review.mdc"
            className="md:col-span-3"
          />
          <textarea
            rows={2}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            aria-label="Paste platform config to import"
            placeholder="Paste SKILL.md or .mdc content here..."
            className="rounded-xl border border-black/15 bg-white px-3 py-2 font-mono text-xs md:col-span-7"
          />
          <Button
            type="button"
            variant="secondary"
            className="md:col-span-2"
            onClick={() =>
              applyImportedDefinition([{ path: importFilename || 'SKILL.md', content: importText }])
            }
            disabled={!importText.trim()}
          >
            Auto-Convert
          </Button>
        </div>

        {importNotice && (
          <p className="text-xs font-medium text-[#2E2F8F]">{importNotice}</p>
        )}
      </Card>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Fields */}
        <Card className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ed-name" className="text-xs font-semibold">
                Name (kebab-case)
              </label>
              <Input
                id="ed-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 font-mono"
              />
              {fieldError('name') && (
                <p className="mt-1 text-[11px] text-red-600">{fieldError('name')}</p>
              )}
            </div>

            <div>
              <label htmlFor="ed-version" className="text-xs font-semibold">
                Version (semver)
              </label>
              <Input
                id="ed-version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="mt-1 font-mono"
              />
              {fieldError('version') && (
                <p className="mt-1 text-[11px] text-red-600">{fieldError('version')}</p>
              )}
            </div>

            <div>
              <label htmlFor="ed-type" className="text-xs font-semibold">
                Type
              </label>
              <select
                id="ed-type"
                value={type}
                onChange={(e) => setType(e.target.value as 'agent' | 'skill')}
                className="mt-1 h-10 w-full rounded-xl border border-black/15 bg-white px-3 text-sm"
              >
                <option value="skill">skill</option>
                <option value="agent">agent</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ed-desc" className="text-xs font-semibold">
              Description
            </label>
            <Input
              id="ed-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1"
            />
            {fieldError('description') && (
              <p className="mt-1 text-[11px] text-red-600">{fieldError('description')}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ed-author" className="text-xs font-semibold">
                Author
              </label>
              <Input
                id="ed-author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="ed-license" className="text-xs font-semibold">
                License
              </label>
              <Input
                id="ed-license"
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="ed-tags" className="text-xs font-semibold">
                Tags (comma separated)
              </label>
              <Input
                id="ed-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold">Capabilities</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {CAPABILITIES.map((cap) => {
                const active = capabilities.includes(cap);
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => toggleCapability(cap)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs transition-colors ${
                      active
                        ? 'bg-[#4B4FBF] text-white'
                        : 'bg-[#FAFAFC] text-[#111111]/75 ring-1 ring-black/15'
                    }`}
                  >
                    {cap}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="ed-paths" className="text-xs font-semibold">
                Allowed Paths
              </label>
              <Input
                id="ed-paths"
                value={pathsText}
                onChange={(e) => setPathsText(e.target.value)}
                className="mt-1 font-mono"
              />
              {fieldError('permissions.paths') && (
                <p className="mt-1 text-[11px] text-red-600">{fieldError('permissions.paths')}</p>
              )}
            </div>
            <div>
              <label htmlFor="ed-hosts" className="text-xs font-semibold">
                Network Hosts
              </label>
              <Input
                id="ed-hosts"
                value={hostsText}
                onChange={(e) => setHostsText(e.target.value)}
                placeholder="api.github.com"
                className="mt-1 font-mono"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={shell}
                  onChange={(e) => setShell(e.target.checked)}
                  className="h-4 w-4 accent-[#4B4FBF]"
                />
                Allow Shell (`permissions.shell`)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ed-deps" className="text-xs font-semibold">
                Dependencies (`name@range`)
              </label>
              <Input
                id="ed-deps"
                value={depsText}
                onChange={(e) => setDepsText(e.target.value)}
                placeholder="lint-rules@^1.0.0"
                className="mt-1 font-mono"
              />
              {fieldError('dependencies') && (
                <p className="mt-1 text-[11px] text-red-600">{fieldError('dependencies')}</p>
              )}
            </div>
            <div>
              <label htmlFor="ed-targets" className="text-xs font-semibold">
                Target Hints
              </label>
              <Input
                id="ed-targets"
                value={targetsText}
                onChange={(e) => setTargetsText(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ed-instructions" className="text-xs font-semibold">
              instructions.md (Markdown prompt body)
            </label>
            <textarea
              id="ed-instructions"
              rows={9}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs focus:border-[#4B4FBF] focus:outline-none"
            />
            {fieldError('instructions.md') && (
              <p className="mt-1 text-[11px] text-red-600">{fieldError('instructions.md')}</p>
            )}
          </div>
        </Card>

        {/* Live Schema Validation & YAML Preview */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#2E2F8F]">
                Live Schema Validation
              </h2>
              <Badge variant={validation.valid ? 'stable' : 'warn'}>
                {validation.valid ? 'Valid UA' : 'Needs Fixes'}
              </Badge>
            </div>

            {validation.issues.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Schema and bundle limits valid ({validation.totalBytes} bytes).</span>
              </div>
            ) : (
              <ul className="mt-3 space-y-1.5 text-xs">
                {validation.issues.map((iss, i) => (
                  <li
                    key={i}
                    className={`flex items-start gap-2 rounded-lg p-2 ${
                      iss.severity === 'error'
                        ? 'bg-red-50 text-red-900'
                        : 'bg-[#FFF3B0] text-[#111111]'
                    }`}
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong className="font-mono">{iss.path}:</strong> {iss.message}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
                Generated ua.yaml
              </div>
              <pre className="mt-1.5 max-h-[300px] overflow-auto rounded-xl bg-[#111111] p-3.5 font-mono text-xs text-[#FAFAFC]">
                {uaYaml}
              </pre>
            </div>
          </Card>

          {drafts.length > 0 && (
            <Card variant="lavender">
              <h2 className="text-sm font-bold text-[#2E2F8F]">Saved Drafts</h2>
              <ul className="mt-3 space-y-2">
                {drafts.map((d) => (
                  <li key={d.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs">
                    <span className="font-mono font-semibold">{d.name}</span>
                    <span className="text-[#111111]/55">
                      {new Date(d.updated_at).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
