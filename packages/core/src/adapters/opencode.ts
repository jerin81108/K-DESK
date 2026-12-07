import type { Capability, UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import {
  defaultUAFromImport,
  formatFrontmatter,
  parseFrontmatter,
  pickPrimaryMarkdownFile,
} from './shared.js';

export const opencodeAdapter: Adapter = {
  id: 'opencode',
  label: 'OpenCode',
  status: 'stable',
  description: 'Exports to .opencode/agent/<name>.md or .opencode/skill/<name>/SKILL.md',
  supportedCapabilities: ['read_files', 'write_files', 'run_shell', 'network', 'git', 'mcp'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return p.includes('.opencode/') || p === 'opencode.json';
    });
  },

  toPlatform(ua: UADefinition): ConvertOutput {
    const { manifest, instructions, assets } = ua;
    const lossyWarnings: LossyWarning[] = [];

    const tools: Record<string, boolean> = {
      read: manifest.capabilities.includes('read_files'),
      write: manifest.capabilities.includes('write_files'),
      edit: manifest.capabilities.includes('write_files'),
      bash: manifest.capabilities.includes('run_shell') || manifest.permissions.shell,
      webfetch: manifest.capabilities.includes('network'),
    };

    for (const cap of manifest.capabilities) {
      if (!this.supportedCapabilities.includes(cap)) {
        lossyWarnings.push({
          code: 'UNSUPPORTED_CAPABILITY',
          feature: `capabilities.${cap}`,
          message: `OpenCode does not natively expose capability "${cap}" in agent frontmatter`,
        });
      }
    }

    if (manifest.permissions.network_hosts.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_NETWORK_HOSTS',
        feature: 'permissions.network_hosts',
        message: 'OpenCode webfetch permission is boolean/ask and cannot filter specific network_hosts',
      });
    }

    if (manifest.permissions.paths.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_PATH_SCOPING',
        feature: 'permissions.paths',
        message: 'OpenCode frontmatter does not restrict read/write tools to specific path globs',
      });
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `OpenCode does not auto-install UA dependencies (${manifest.dependencies.join(', ')})`,
      });
    }

    const entryPath =
      manifest.type === 'agent'
        ? `.opencode/agent/${manifest.name}.md`
        : `.opencode/skill/${manifest.name}/SKILL.md`;

    const frontmatter: Record<string, unknown> = {
      description: manifest.description,
      mode: manifest.type === 'agent' ? 'subagent' : 'skill',
      tools,
      permission: {
        bash: tools.bash ? 'allow' : 'deny',
        edit: tools.edit ? 'allow' : 'deny',
        webfetch: tools.webfetch ? 'allow' : 'deny',
      },
    };

    const files: OutputFile[] = [
      {
        path: entryPath,
        content: formatFrontmatter(frontmatter, instructions),
      },
    ];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      const targetPath =
        manifest.type === 'agent'
          ? `.opencode/agent/${manifest.name}-assets/${rel}`
          : `.opencode/skill/${manifest.name}/assets/${rel}`;
      files.push({
        path: targetPath,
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
      (p) => p.includes('.opencode/') && p.endsWith('.md')
    );
    if (!primary) {
      throw new Error('No OpenCode agent or skill markdown file found');
    }

    const { data, body } = parseFrontmatter(primary.content);
    const normalizedPath = primary.path.replace(/\\/g, '/');
    const inferredType = normalizedPath.includes('/agent/') ? 'agent' : 'skill';
    const baseName = normalizedPath
      .split('/')
      .pop()
      ?.replace(/\.md$/i, '')
      .replace(/^SKILL$/i, '');

    const rawName =
      baseName && baseName.length > 0
        ? baseName
        : normalizedPath.split('/').filter(Boolean).slice(-2, -1)[0] || 'opencode-skill';

    const caps = new Set<Capability>();
    const tools = (data.tools ?? {}) as Record<string, unknown>;
    if (tools.read !== false) caps.add('read_files');
    if (tools.write === true || tools.edit === true) caps.add('write_files');
    if (tools.bash === true) caps.add('run_shell');
    if (tools.webfetch === true) caps.add('network');

    const assets = files
      .filter((f) => f.path !== primary.path)
      .map((f) => {
        const clean = f.path.replace(/\\/g, '/').replace(/^.*\/assets\//, '');
        return {
          path: clean.startsWith('assets/') ? clean : `assets/${clean}`,
          content: f.content,
          sizeBytes: new TextEncoder().encode(f.content).byteLength,
        };
      });

    return defaultUAFromImport({
      name: rawName,
      type: inferredType,
      description: typeof data.description === 'string' ? data.description : undefined,
      instructions: body,
      capabilities: Array.from(caps),
      shell: caps.has('run_shell'),
      targets_hint: ['opencode'],
      assets,
    });
  },
};
