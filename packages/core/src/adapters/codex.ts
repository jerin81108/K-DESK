import type { UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import { defaultUAFromImport, pickPrimaryMarkdownFile } from './shared.js';

export const codexAdapter: Adapter = {
  id: 'codex',
  label: 'OpenAI Codex',
  status: 'stable',
  description: 'Exports to AGENTS.md repository instructions',
  supportedCapabilities: ['read_files', 'write_files', 'run_shell'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return p === 'AGENTS.md' || p.endsWith('/AGENTS.md');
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
          message: `Codex AGENTS.md has no declarative enforcement for "${cap}"`,
        });
      }
    }

    if (manifest.permissions.paths.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_PATH_SCOPING',
        feature: 'permissions.paths',
        message: 'AGENTS.md cannot sandbox tool access to specific path globs',
      });
    }

    if (manifest.permissions.network_hosts.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_NETWORK_HOSTS',
        feature: 'permissions.network_hosts',
        message: 'AGENTS.md cannot configure network host allowlists',
      });
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `Codex AGENTS.md does not resolve UA dependencies (${manifest.dependencies.join(', ')})`,
      });
    }

    const metaComment = `<!-- kdesk-ua: name=${manifest.name} version=${manifest.version} type=${manifest.type} -->`;
    const body = [
      metaComment,
      `# ${manifest.name}`,
      '',
      `> ${manifest.description}`,
      '',
      `- Capabilities: ${manifest.capabilities.join(', ') || 'none'}`,
      `- Shell allowed: ${manifest.permissions.shell ? 'yes' : 'no'}`,
      '',
      instructions.trim(),
      '',
    ].join('\n');

    const files: OutputFile[] = [{ path: 'AGENTS.md', content: body }];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      files.push({
        path: `.codex/${manifest.name}/assets/${rel}`,
        content: asset.content,
      });
    }

    return { platform: this.id, files, lossyWarnings };
  },

  fromPlatform(files: InputFile[]): UADefinition {
    const primary = pickPrimaryMarkdownFile(files, (p) => p === 'AGENTS.md' || p.endsWith('/AGENTS.md'));
    if (!primary) {
      throw new Error('No AGENTS.md file found');
    }

    const content = primary.content.replace(/\r\n/g, '\n');
    const metaMatch = content.match(/<!--\s*kdesk-ua:\s*name=([^\s]+)\s+version=([^\s]+)\s+type=(agent|skill)\s*-->/);
    const h1Match = content.match(/^#\s+([^\n]+)/m);
    const descMatch = content.match(/^>\s+([^\n]+)/m);

    const name = metaMatch?.[1] ?? h1Match?.[1] ?? 'codex-agents';
    const type = (metaMatch?.[3] as 'agent' | 'skill' | undefined) ?? 'agent';

    const cleanedBody = content
      .replace(/<!--\s*kdesk-ua:[^>]+-->\n?/, '')
      .trim();

    return defaultUAFromImport({
      name,
      type,
      description: descMatch?.[1],
      instructions: cleanedBody,
      capabilities: ['read_files', 'write_files'],
      targets_hint: ['codex'],
    });
  },
};
