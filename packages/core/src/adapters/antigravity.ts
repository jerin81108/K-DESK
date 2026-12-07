import type { Capability, UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import {
  defaultUAFromImport,
  formatFrontmatter,
  parseFrontmatter,
  pickPrimaryMarkdownFile,
} from './shared.js';

export const antigravityAdapter: Adapter = {
  id: 'antigravity',
  label: 'Antigravity',
  status: 'stable',
  description: 'Exports to .agent/skills/<name>/SKILL.md or .agent/agents/<name>.md',
  supportedCapabilities: ['read_files', 'write_files', 'run_shell', 'network', 'git', 'browser', 'mcp'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return p.includes('.agent/skills/') || p.includes('.agent/agents/');
    });
  },

  toPlatform(ua: UADefinition): ConvertOutput {
    const { manifest, instructions, assets } = ua;
    const lossyWarnings: LossyWarning[] = [];

    for (const cap of manifest.capabilities) {
      if (!this.supportedCapabilities.includes(cap)) {
        lossyWarnings.push({
          code: 'UNSUPPORTED_CAPABILITY',
          feature: `capabilities.${cap}`,
          message: `Antigravity skill manifest does not map "${cap}" directly`,
        });
      }
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `Antigravity skill loader does not auto-install UA dependencies (${manifest.dependencies.join(', ')})`,
      });
    }

    const baseDir =
      manifest.type === 'agent'
        ? `.agent/agents/${manifest.name}`
        : `.agent/skills/${manifest.name}`;

    const entryPath =
      manifest.type === 'agent'
        ? `.agent/agents/${manifest.name}.md`
        : `${baseDir}/SKILL.md`;

    const frontmatter: Record<string, unknown> = {
      name: manifest.name,
      description: manifest.description,
      capabilities: manifest.capabilities,
      allowed_paths: manifest.permissions.paths,
      shell: manifest.permissions.shell,
    };

    const files: OutputFile[] = [
      {
        path: entryPath,
        content: formatFrontmatter(frontmatter, instructions),
      },
    ];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      files.push({
        path: manifest.type === 'agent' ? `${baseDir}-assets/${rel}` : `${baseDir}/assets/${rel}`,
        content: asset.content,
      });
    }

    return { platform: this.id, files, lossyWarnings };
  },

  fromPlatform(files: InputFile[]): UADefinition {
    const primary = pickPrimaryMarkdownFile(
      files,
      (p) => p.includes('.agent/skills/') || p.includes('.agent/agents/')
    );
    if (!primary) {
      throw new Error('No Antigravity skill or agent markdown file found');
    }

    const { data, body } = parseFrontmatter(primary.content);
    const normalized = primary.path.replace(/\\/g, '/');
    const inferredType = normalized.includes('.agent/agents/') ? 'agent' : 'skill';
    const rawName =
      typeof data.name === 'string'
        ? data.name
        : normalized.split('/').filter(Boolean).slice(-2, -1)[0] || 'antigravity-skill';

    const caps = Array.isArray(data.capabilities)
      ? (data.capabilities.map(String) as Capability[])
      : (['read_files'] as Capability[]);
    const paths = Array.isArray(data.allowed_paths) ? data.allowed_paths.map(String) : [];

    return defaultUAFromImport({
      name: rawName,
      type: inferredType,
      description: typeof data.description === 'string' ? data.description : undefined,
      instructions: body,
      capabilities: caps,
      paths,
      shell: Boolean(data.shell),
      targets_hint: ['antigravity'],
    });
  },
};
