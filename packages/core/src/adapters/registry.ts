import { isSafeRelativePath, type UADefinition } from '../schema/ua.js';
import type { Adapter, ConvertOutput, InputFile, PlatformInfo } from './types.js';
import { claudeCodeAdapter } from './claudeCode.js';
import { opencodeAdapter } from './opencode.js';
import { cursorAdapter } from './cursor.js';
import { windsurfAdapter } from './windsurf.js';
import { codexAdapter } from './codex.js';
import { antigravityAdapter } from './antigravity.js';

const PLANNED_PLATFORMS: PlatformInfo[] = [
  {
    id: 'copilot',
    label: 'GitHub Copilot',
    status: 'beta',
    description: 'Exports to .github/copilot-instructions.md',
    implemented: false,
  },
  {
    id: 'cline',
    label: 'Cline',
    status: 'beta',
    description: 'Exports to .clinerules/*.md',
    implemented: false,
  },
  {
    id: 'aider',
    label: 'Aider',
    status: 'planned',
    description: 'Exports to CONVENTIONS.md',
    implemented: false,
  },
  {
    id: 'roo-code',
    label: 'Roo Code',
    status: 'planned',
    description: 'Exports to .roo/rules/*.md',
    implemented: false,
  },
  {
    id: 'continue',
    label: 'Continue.dev',
    status: 'planned',
    description: 'Exports to .continue/rules/*.md',
    implemented: false,
  },
  {
    id: 'zed',
    label: 'Zed AI',
    status: 'planned',
    description: 'Exports to .zed/rules.md',
    implemented: false,
  },
];

export class AdapterRegistry {
  private adapters = new Map<string, Adapter>();

  register(adapter: Adapter): this {
    this.adapters.set(adapter.id, adapter);
    return this;
  }

  get(id: string): Adapter | undefined {
    return this.adapters.get(id);
  }

  listAdapters(): Adapter[] {
    return Array.from(this.adapters.values());
  }

  listPlatforms(): PlatformInfo[] {
    const implemented: PlatformInfo[] = this.listAdapters().map((a) => ({
      id: a.id,
      label: a.label,
      status: a.status,
      description: a.description,
      implemented: true,
    }));

    const planned = PLANNED_PLATFORMS.filter((p) => !this.adapters.has(p.id));
    return [...implemented, ...planned];
  }

  detect(files: InputFile[]): Adapter | undefined {
    for (const adapter of this.adapters.values()) {
      if (adapter.detect(files)) return adapter;
    }
    return undefined;
  }

  convert(ua: UADefinition, platformId: string): ConvertOutput {
    const adapter = this.adapters.get(platformId);
    if (!adapter) {
      const available = this.listAdapters()
        .map((a) => a.id)
        .join(', ');
      throw new Error(
        `Unknown or unimplemented platform "${platformId}". Available adapters: ${available}`
      );
    }

    const result = adapter.toPlatform(ua);
    for (const file of result.files) {
      if (!isSafeRelativePath(file.path)) {
        throw new Error(`Adapter "${platformId}" produced unsafe output path "${file.path}"`);
      }
    }
    return result;
  }

  importFromFiles(files: InputFile[], platformId?: string): {
    detectedPlatform: string;
    definition: UADefinition;
  } {
    const adapter = platformId ? this.adapters.get(platformId) : this.detect(files);
    if (!adapter) {
      throw new Error(
        platformId
          ? `Unknown platform "${platformId}"`
          : 'Could not detect platform format from uploaded files'
      );
    }

    return {
      detectedPlatform: adapter.id,
      definition: adapter.fromPlatform(files),
    };
  }
}

export const defaultRegistry = new AdapterRegistry()
  .register(claudeCodeAdapter)
  .register(opencodeAdapter)
  .register(cursorAdapter)
  .register(windsurfAdapter)
  .register(codexAdapter)
  .register(antigravityAdapter);
