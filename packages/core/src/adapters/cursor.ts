import type { UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, LossyWarning, OutputFile } from './types.js';
import {
  defaultUAFromImport,
  formatFrontmatter,
  parseFrontmatter,
  pickPrimaryMarkdownFile,
} from './shared.js';

export const cursorAdapter: Adapter = {
  id: 'cursor',
  label: 'Cursor',
  status: 'stable',
  description: 'Exports to .cursor/rules/<name>.mdc rule files',
  supportedCapabilities: ['read_files'],

  detect(files: InputFile[]): boolean {
    return files.some((f) => {
      const p = f.path.replace(/\\/g, '/');
      return p.includes('.cursor/rules/') || p.endsWith('.mdc') || p === '.cursorrules';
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
          message: `Cursor .mdc rules are declarative prompt rules and cannot enforce "${cap}"`,
        });
      }
    }

    if (manifest.permissions.shell) {
      lossyWarnings.push({
        code: 'LOSSY_SHELL_PERMISSION',
        feature: 'permissions.shell',
        message: 'Cursor .mdc rules cannot enforce or grant shell execution permissions',
      });
    }

    if (manifest.permissions.network_hosts.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_NETWORK_HOSTS',
        feature: 'permissions.network_hosts',
        message: 'Cursor .mdc rules cannot enforce network_hosts allowlists',
      });
    }

    if (manifest.dependencies.length > 0) {
      lossyWarnings.push({
        code: 'LOSSY_DEPENDENCIES',
        feature: 'dependencies',
        message: `Cursor does not resolve UA dependencies (${manifest.dependencies.join(', ')})`,
      });
    }

    const frontmatter: Record<string, unknown> = {
      description: manifest.description,
      globs: manifest.permissions.paths.length > 0 ? manifest.permissions.paths : ['**/*'],
      alwaysApply: manifest.permissions.paths.length === 0,
    };

    const files: OutputFile[] = [
      {
        path: `.cursor/rules/${manifest.name}.mdc`,
        content: formatFrontmatter(frontmatter, instructions),
      },
    ];

    for (const asset of assets) {
      const rel = asset.path.replace(/^assets\//, '');
      files.push({
        path: `.cursor/rules/${manifest.name}-assets/${rel}`,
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
      (p) => p.includes('.cursor/rules/') || p.endsWith('.mdc') || p === '.cursorrules'
    );
    if (!primary) {
      throw new Error('No Cursor .mdc or .cursorrules file found');
    }

    const normalizedPath = primary.path.replace(/\\/g, '/');
    const isLegacy = normalizedPath.endsWith('.cursorrules');
    const { data, body } = isLegacy
      ? { data: {}, body: primary.content.trim() }
      : parseFrontmatter(primary.content);

    const fileSlug =
      normalizedPath
        .split('/')
        .pop()
        ?.replace(/\.(mdc|md)$/i, '')
        .replace(/^\./, '') || 'cursor-rule';

    const globs = Array.isArray(data.globs)
      ? data.globs.map(String)
      : typeof data.globs === 'string'
      ? data.globs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const assets = files
      .filter((f) => f.path !== primary.path)
      .map((f) => {
        const clean = f.path.replace(/\\/g, '/').replace(/^.*-assets\//, '');
        return {
          path: clean.startsWith('assets/') ? clean : `assets/${clean}`,
          content: f.content,
          sizeBytes: new TextEncoder().encode(f.content).byteLength,
        };
      });

    return defaultUAFromImport({
      name: fileSlug,
      type: 'skill',
      description: typeof data.description === 'string' ? data.description : undefined,
      instructions: body,
      capabilities: ['read_files'],
      paths: globs.filter((g) => g !== '**/*'),
      shell: false,
      targets_hint: ['cursor'],
      assets,
    });
  },
};
