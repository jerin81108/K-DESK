import { parseDocument, stringify } from 'yaml';
import { KEBAB_SLUG_REGEX, type UADefinition } from '../schema/ua.js';
import type { InputFile } from './types.js';

/**
 * Safely splits markdown with YAML frontmatter (`---\n...\n---\n<body>`)
 * using strict core YAML parsing (no custom tags).
 */
export function parseFrontmatter(markdown: string): {
  data: Record<string, unknown>;
  body: string;
} {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { data: {}, body: normalized.trim() };
  }

  const rawFrontmatter = match[1] ?? '';
  const body = (match[2] ?? '').trim();

  const doc = parseDocument(rawFrontmatter, {
    schema: 'core',
    customTags: [],
    strict: true,
  });

  if (doc.errors.length > 0) {
    throw new Error(`Invalid YAML frontmatter: ${doc.errors[0]?.message}`);
  }

  const parsed = doc.toJS({ maxAliasCount: 15 });
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { data: {}, body };
  }

  return { data: parsed as Record<string, unknown>, body };
}

export function formatFrontmatter(
  frontmatter: Record<string, unknown>,
  body: string
): string {
  const yamlStr = stringify(frontmatter, { lineWidth: 100 }).trim();
  return `---\n${yamlStr}\n---\n\n${body.trim()}\n`;
}

export function slugifyName(input: string, fallback = 'imported-skill'): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  if (cleaned.length >= 2 && KEBAB_SLUG_REGEX.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export function pickPrimaryMarkdownFile(
  files: InputFile[],
  preferredMatcher: (p: string) => boolean
): InputFile | undefined {
  const preferred = files.find((f) => preferredMatcher(f.path.replace(/\\/g, '/')));
  if (preferred) return preferred;
  return files.find((f) => /\.(md|mdc)$/i.test(f.path));
}

export function defaultUAFromImport(partial: {
  name: string;
  type?: 'agent' | 'skill';
  description?: string;
  instructions: string;
  capabilities?: UADefinition['manifest']['capabilities'];
  paths?: string[];
  shell?: boolean;
  targets_hint?: string[];
  assets?: UADefinition['assets'];
}): UADefinition {
  const desc =
    partial.description && partial.description.trim().length >= 10
      ? partial.description.trim().slice(0, 500)
      : `Imported ${partial.type ?? 'skill'} definition for ${partial.name}.`;

  return {
    manifest: {
      name: slugifyName(partial.name),
      version: '0.1.0',
      type: partial.type ?? 'skill',
      description: desc,
      author: 'imported',
      license: 'MIT',
      tags: ['imported'],
      capabilities: partial.capabilities ?? ['read_files'],
      permissions: {
        paths: partial.paths ?? [],
        network_hosts: [],
        shell: partial.shell ?? false,
      },
      dependencies: [],
      targets_hint: partial.targets_hint,
    },
    instructions: partial.instructions.trim() || `# ${partial.name}\n\nImported instructions.`,
    assets: partial.assets ?? [],
  };
}
