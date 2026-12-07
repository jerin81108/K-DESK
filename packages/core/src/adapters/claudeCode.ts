import type { Capability, UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import {
  defaultUAFromImport,
  formatFrontmatter,
  parseFrontmatter,
  pickPrimaryMarkdownFile,
} from './shared.js';

const CAPABILITY_TO_CLAUDE_TOOL: Partial<Record<Capability, string[]>> = {
  read_files: ['Read', 'Glob', 'Grep'],
  write_files: ['Write', 'Edit'],
  run_shell: ['Bash'],
  network: ['WebFetch', 'WebSearch'],
  git: ['Bash'],
  mcp: ['MCP'],
};

function mapClaudeToolsToCapabilities(rawTools: unknown): Capability[] {
  const list = Array.isArray(rawTools)
    ? rawTools.map(String)
    : typeof rawTools === 'string'
    ? rawTools.split(',').map((s) => s.trim())
    : [];

  const caps = new Set<Capability>();
  for (const tool of list) {
    const lower = tool.toLowerCase();
    if (['read', 'glob', 'grep'].includes(lower)) caps.add('read_files');
    if (['write', 'edit', 'multiedit'].includes(lower)) caps.add('write_files');
    if (lower === 'bash') caps.add('run_shell');
    if (['webfetch', 'websearch'].includes(lower)) caps.add('network');
    if (lower.startsWith('mcp')) caps.add('mcp');
  }
  return caps.size > 0 ? Array.from(caps) : ['read_files'];
}

export const claudeCodeAdapter: Adapter = {
  id: 'claude-code',
  label: 'Claude Code',
  status: 'stable',
  description: 'Exports to .claude/skills/<name>/SKILL.md or .claude/agents/<name>.md',
  supportedCapabilities: ['read_files', 'write_files', 'run_shell', 'network', 'git', 'mcp'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return (
        p === 'SKILL.md' ||
        p.endsWith('/SKILL.md') ||
        p.includes('.claude/skills/') ||
        p.includes('.claude/agents/')
      );
    });
  },

  toPlatform(ua: UADefinition): ConvertOutput {
    const { manifest, instructions, assets } = ua;
    const lossyWarnings: LossyWarning[] = [];

    const tools = new Set<string>();
    for (const cap of manifest.capabilities) {
      const mapped = CAPABILITY_TO_CLAUDE_TOOL[cap];
      if (mapped) {
        for (const t of mapped) tools.add(t);
      } else {
        lossyWarnings.push({
          code: 'UNSUPPORTED_CAPABILITY',
          feature: `capabilities.${cap}`,
          message: `Claude Code SKILL.md has no direct tool mapping for capability "${cap}"`,
        });
      }
    }

    if (manifest.permissions.network_hosts.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_NETWORK_HOSTS',
        feature: 'permissions.network_hosts',
        message:
          'Claude Code SKILL.md frontmatter cannot enforce per-host network allowlists; enforce via settings.json or hooks',
      });
    }

    if (manifest.permissions.paths.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_PATH_SCOPING',
        feature: 'permissions.paths',
        message:
          'Claude Code SKILL.md does not restrict file tool globs natively; paths are documented as guidance only',
      });
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `Claude Code does not resolve UA dependencies (${manifest.dependencies.join(', ')}) automatically`,
      });
    }

    const baseDir =
      manifest.type === 'agent'
        ? `.claude/agents/${manifest.name}`
        : `.claude/skills/${manifest.name}`;

    const entryPath =
      manifest.type === 'agent'
        ? `.claude/agents/${manifest.name}.md`
        : `${baseDir}/SKILL.md`;

    const frontmatter: Record<string, unknown> = {
      name: manifest.name,
      description: manifest.description,
    };

    if (tools.size > 0) {
      frontmatter['allowed-tools'] = Array.from(tools).join(', ');
    }

    const files: OutputFile[] = [
      {
        path: entryPath,
        content: formatFrontmatter(frontmatter, instructions),
      },
    ];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      const targetAssetPath =
        manifest.type === 'agent'
          ? `.claude/agents/${manifest.name}-assets/${rel}`
          : `${baseDir}/assets/${rel}`;
      files.push({
        path: targetAssetPath,
        content: asset.content,
      });
    }

    return {
      platform: this.id,
      files,
      lossyWarnings,
    };
  },

  fromPlatform(files: InputFile[]): UADefinition {
    const primary = pickPrimaryMarkdownFile(
      files,
      (p) => p.endsWith('SKILL.md') || p.includes('.claude/agents/')
    );
    if (!primary) {
      throw new Error('No Claude Code SKILL.md or agent markdown file found');
    }

    const { data, body } = parseFrontmatter(primary.content);
    const normalizedPath = primary.path.replace(/\\/g, '/');
    const inferredType = normalizedPath.includes('.claude/agents/') ? 'agent' : 'skill';
    const rawName =
      typeof data.name === 'string'
        ? data.name
        : normalizedPath.split('/').filter(Boolean).slice(-2, -1)[0] || 'claude-skill';

    const capabilities = mapClaudeToolsToCapabilities(data['allowed-tools'] ?? data.tools);

    const assets = files
      .filter((f) => f.path !== primary.path)
      .map((f) => {
        const clean = f.path.replace(/\\/g, '/').replace(/^.*\/assets\//, '');
        const assetPath = clean.startsWith('assets/') ? clean : `assets/${clean}`;
        return {
          path: assetPath,
          content: f.content,
          sizeBytes: new TextEncoder().encode(f.content).byteLength,
        };
      });

    return defaultUAFromImport({
      name: rawName,
      type: inferredType,
      description: typeof data.description === 'string' ? data.description : undefined,
      instructions: body,
      capabilities,
      shell: capabilities.includes('run_shell'),
      targets_hint: ['claude-code'],
      assets,
    });
  },
};
