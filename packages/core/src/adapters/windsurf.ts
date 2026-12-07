import type { UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import {
  defaultUAFromImport,
  formatFrontmatter,
  parseFrontmatter,
  pickPrimaryMarkdownFile,
} from './shared.js';

export const windsurfAdapter: Adapter = {
  id: 'windsurf',
  label: 'Windsurf',
  status: 'stable',
  description: 'Exports to .windsurf/rules/<name>.md rule files',
  supportedCapabilities: ['read_files'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return p.includes('.windsurf/rules/') || p === '.windsurfrules';
    });
  },

  toPlatform(ua: UADefinition): ConvertOutput {
    const { manifest, instructions, assets } = ua;
    const lossyWarnings: LossyWarning[] = [];

    for (const cap of manifest.capabilities) {
      if (cap !== 'read_files') {
        lossyWarnings.push({
          code: 'UNSUPPORTED_CAPABILITY',
          feature: `capabilities.${cap}`,
          message: `Windsurf rules are declarative instructions and cannot enforce "${cap}"`,
        });
      }
    }

    if (manifest.permissions.shell) {
      lossyWarnings.push({
        code: 'LOSSY_SHELL_PERMISSION',
        feature: 'permissions.shell',
        message: 'Windsurf rule files cannot enforce shell execution permissions',
      });
    }

    if (manifest.permissions.network_hosts.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_NETWORK_HOSTS',
        feature: 'permissions.network_hosts',
        message: 'Windsurf rule files cannot filter network_hosts allowlists',
      });
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `Windsurf does not resolve UA dependencies (${manifest.dependencies.join(', ')})`,
      });
    }

    const hasGlobs = manifest.permissions.paths.length > 0;
    const frontmatter: Record<string, unknown> = {
      trigger: hasGlobs ? 'glob' : 'model_decision',
      description: manifest.description,
      ...(hasGlobs ? { globs: manifest.permissions.paths } : {}),
    };

    const files: OutputFile[] = [
      {
        path: `.windsurf/rules/${manifest.name}.md`,
        content: formatFrontmatter(frontmatter, instructions),
      },
    ];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      files.push({
        path: `.windsurf/rules/${manifest.name}-assets/${rel}`,
        content: asset.content,
      });
    }

    return { platform: this.id, files, lossyWarnings };
  },

  fromPlatform(files: InputFile[]): UADefinition {
    const primary = pickPrimaryMarkdownFile(
      files,
      (p) => p.includes('.windsurf/rules/') || p === '.windsurfrules'
    );
    if (!primary) {
      throw new Error('No Windsurf rule file found');
    }

    const normalizedPath = primary.path.replace(/\\/g, '/');
    const isLegacy = normalizedPath.endsWith('.windsurfrules');
    const { data, body } = isLegacy
      ? { data: {}, body: primary.content.trim() }
      : parseFrontmatter(primary.content);

    const slug =
      normalizedPath
        .split('/')
        .pop()
        ?.replace(/\.md$/i, '')
        .replace(/^\./, '') || 'windsurf-rule';

    const globs = Array.isArray(data.globs) ? data.globs.map(String) : [];

    return defaultUAFromImport({
      name: slug,
      type: 'skill',
      description: typeof data.description === 'string' ? data.description : undefined,
      instructions: body,
      capabilities: ['read_files'],
      paths: globs,
      shell: false,
      targets_hint: ['windsurf'],
    });
  },
};
