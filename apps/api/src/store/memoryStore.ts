import { randomUUID } from 'node:crypto';
import semver from 'semver';
import { SEED_DEFINITIONS, type TrustReport, type UAManifest } from '@kdesk/core';
import type {
  AuditLogRecord,
  AuthUser,
  CatalogItemRecord,
  CatalogStore,
  DraftRecord,
  ItemVersionRecord,
  ItemsFilter,
  OrgPolicy,
  OrgRecord,
} from './types.js';

export class InMemoryCatalogStore implements CatalogStore {
  private items = new Map<string, CatalogItemRecord>();
  private versions = new Map<string, ItemVersionRecord[]>();
  private orgs = new Map<string, OrgRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private drafts = new Map<string, DraftRecord>();

  constructor(seedDefault = true) {
    if (seedDefault) {
      this.seedDefaults();
    }
  }

  private seedDefaults() {
    const acmeOrg: OrgRecord = {
      id: 'org-acme',
      slug: 'acme-eng',
      name: 'Acme Engineering',
      policy: {
        blocked_capabilities: ['run_shell'],
        min_trust_score: 70,
        require_approval: false,
      },
      memberIds: ['user-alice', 'user-admin'],
    };
    this.orgs.set(acmeOrg.slug, acmeOrg);

    const now = new Date().toISOString();

    for (const seed of SEED_DEFINITIONS) {
      const m = seed.definition.manifest;
      const itemId = randomUUID();
      const item: CatalogItemRecord = {
        id: itemId,
        name: m.name,
        type: m.type,
        description: m.description,
        author_id: 'user-alice',
        author_name: m.author,
        org_id: null,
        org_slug: null,
        visibility: 'public',
        status: 'approved',
        latest_version: m.version,
        trust_score: seed.trustScore,
        platforms: m.targets_hint ?? ['claude-code', 'opencode', 'cursor'],
        tags: m.tags,
        downloads_count: 0,
        created_at: now,
        updated_at: now,
      };
      this.items.set(item.name, item);

      const ver: ItemVersionRecord = {
        id: randomUUID(),
        item_id: itemId,
        version: m.version,
        manifest: m,
        instructions: seed.definition.instructions,
        assets: seed.definition.assets,
        content_hash: '0'.repeat(64),
        trust_score: seed.trustScore,
        trust_report: {
          score: seed.trustScore,
          criticalFailed: false,
          canPublish: true,
          contentHash: '0'.repeat(64),
          signed: false,
          checks: [],
        },
        changelog: seed.changelog,
        published_by: 'user-alice',
        created_at: now,
      };
      this.versions.set(item.name, [ver]);
    }
  }

  private canViewItem(item: CatalogItemRecord, user: AuthUser | null): boolean {
    if (user?.role === 'admin') return true;
    if (user && item.author_id === user.id) return true;
    if (item.visibility === 'public' && item.status === 'approved') return true;
    if (item.visibility === 'private' && item.org_id && user?.orgIds.includes(item.org_id)) {
      return item.status !== 'revoked';
    }
    return false;
  }

  async listItems(
    filter: ItemsFilter,
    user: AuthUser | null
  ): Promise<{ items: CatalogItemRecord[]; total: number }> {
    let list = Array.from(this.items.values()).filter((i) => this.canViewItem(i, user));

    if (filter.q && filter.q.trim().length > 0) {
      const q = filter.q.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.author_name.toLowerCase().includes(q) ||
          i.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (filter.type) {
      list = list.filter((i) => i.type === filter.type);
    }
    if (filter.platform) {
      list = list.filter((i) => i.platforms.includes(filter.platform!));
    }
    if (filter.tag) {
      list = list.filter((i) => i.tags.includes(filter.tag!));
    }
    if (typeof filter.minTrust === 'number') {
      list = list.filter((i) => i.trust_score >= filter.minTrust!);
    }
    if (filter.orgSlug) {
      list = list.filter((i) => i.org_slug === filter.orgSlug);
    }

    list.sort((a, b) => b.trust_score - a.trust_score || b.downloads_count - a.downloads_count);
    const total = list.length;
    const paged = list.slice(filter.offset, filter.offset + filter.limit);
    return { items: paged, total };
  }

  async getItemByName(name: string, user: AuthUser | null) {
    const item = this.items.get(name);
    if (!item || !this.canViewItem(item, user)) return null;
    const versions = [...(this.versions.get(name) ?? [])].reverse();
    return { item, versions };
  }

  async getItemVersion(name: string, version: string, user: AuthUser | null) {
    const item = this.items.get(name);
    if (!item || !this.canViewItem(item, user)) return null;
    const found = (this.versions.get(name) ?? []).find((v) => v.version === version);
    if (!found) return null;
    return { item, version: found };
  }

  async publishVersion(input: {
    user: AuthUser;
    manifest: UAManifest;
    instructions: string;
    assets: Array<{ path: string; content: string; sizeBytes: number }>;
    trustReport: TrustReport;
    changelog: string;
    visibility: 'public' | 'private';
    orgSlug?: string;
  }): Promise<
    | { ok: true; item: CatalogItemRecord; version: ItemVersionRecord }
    | { ok: false; statusCode: number; code: string; message: string }
  > {
    let org: OrgRecord | undefined;
    if (input.orgSlug) {
      org = this.orgs.get(input.orgSlug);
      if (!org) {
        return {
          ok: false,
          statusCode: 404,
          code: 'ORG_NOT_FOUND',
          message: `Organisation "${input.orgSlug}" not found`,
        };
      }
      if (!org.memberIds.includes(input.user.id) && input.user.role !== 'admin') {
        return {
          ok: false,
          statusCode: 403,
          code: 'NOT_ORG_MEMBER',
          message: `You are not a member of organisation "${input.orgSlug}"`,
        };
      }

      // Enforce organisation governance policy
      const blocked = input.manifest.capabilities.filter((c) =>
        org!.policy.blocked_capabilities.includes(c)
      );
      if (blocked.length > 0) {
        return {
          ok: false,
          statusCode: 403,
          code: 'ORG_POLICY_BLOCKED_CAPABILITY',
          message: `Organisation policy blocks capability: ${blocked.join(', ')}`,
        };
      }
      if (input.trustReport.score < org.policy.min_trust_score) {
        return {
          ok: false,
          statusCode: 403,
          code: 'ORG_POLICY_TRUST_TOO_LOW',
          message: `Trust score ${input.trustReport.score} is below org minimum ${org.policy.min_trust_score}`,
        };
      }
    }

    const existing = this.items.get(input.manifest.name);
    const now = new Date().toISOString();

    if (existing) {
      if (existing.author_id !== input.user.id && input.user.role !== 'admin') {
        return {
          ok: false,
          statusCode: 403,
          code: 'FORBIDDEN_OWNER',
          message: `Package "${input.manifest.name}" is owned by another publisher`,
        };
      }

      const existingVersions = this.versions.get(existing.name) ?? [];
      if (existingVersions.some((v) => v.version === input.manifest.version)) {
        return {
          ok: false,
          statusCode: 409,
          code: 'IMMUTABLE_VERSION_EXISTS',
          message: `Version ${input.manifest.version} already exists and is immutable`,
        };
      }

      if (!semver.gt(input.manifest.version, existing.latest_version)) {
        return {
          ok: false,
          statusCode: 409,
          code: 'SEMVER_BUMP_REQUIRED',
          message: `New version (${input.manifest.version}) must be strictly greater than latest (${existing.latest_version})`,
        };
      }

      existing.latest_version = input.manifest.version;
      existing.description = input.manifest.description;
      existing.trust_score = input.trustReport.score;
      existing.platforms = input.manifest.targets_hint ?? existing.platforms;
      existing.tags = input.manifest.tags;
      existing.updated_at = now;

      const verRecord: ItemVersionRecord = {
        id: randomUUID(),
        item_id: existing.id,
        version: input.manifest.version,
        manifest: input.manifest,
        instructions: input.instructions,
        assets: input.assets,
        content_hash: input.trustReport.contentHash,
        trust_score: input.trustReport.score,
        trust_report: input.trustReport,
        changelog: input.changelog,
        published_by: input.user.id,
        created_at: now,
      };
      existingVersions.push(verRecord);

      this.auditLogs.unshift({
        id: randomUUID(),
        actor_id: input.user.id,
        actor_name: input.user.username,
        org_id: existing.org_id,
        action: 'publish',
        target_type: 'item_version',
        target_id: `${existing.name}@${verRecord.version}`,
        metadata: { content_hash: verRecord.content_hash, trust_score: verRecord.trust_score },
        created_at: now,
      });

      return { ok: true, item: existing, version: verRecord };
    }

    const itemId = randomUUID();
    const status = org?.policy.require_approval ? 'pending' : 'approved';
    const newItem: CatalogItemRecord = {
      id: itemId,
      name: input.manifest.name,
      type: input.manifest.type,
      description: input.manifest.description,
      author_id: input.user.id,
      author_name: input.manifest.author,
      org_id: org?.id ?? null,
      org_slug: org?.slug ?? null,
      visibility: input.visibility,
      status,
      latest_version: input.manifest.version,
      trust_score: input.trustReport.score,
      platforms: input.manifest.targets_hint ?? ['claude-code', 'opencode', 'cursor'],
      tags: input.manifest.tags,
      downloads_count: 0,
      created_at: now,
      updated_at: now,
    };
    const verRecord: ItemVersionRecord = {
      id: randomUUID(),
      item_id: itemId,
      version: input.manifest.version,
      manifest: input.manifest,
      instructions: input.instructions,
      assets: input.assets,
      content_hash: input.trustReport.contentHash,
      trust_score: input.trustReport.score,
      trust_report: input.trustReport,
      changelog: input.changelog,
      published_by: input.user.id,
      created_at: now,
    };

    this.items.set(newItem.name, newItem);
    this.versions.set(newItem.name, [verRecord]);

    this.auditLogs.unshift({
      id: randomUUID(),
      actor_id: input.user.id,
      actor_name: input.user.username,
      org_id: newItem.org_id,
      action: 'publish',
      target_type: 'item_version',
      target_id: `${newItem.name}@${verRecord.version}`,
      metadata: { content_hash: verRecord.content_hash, trust_score: verRecord.trust_score },
      created_at: now,
    });

    return { ok: true, item: newItem, version: verRecord };
  }

  async trackDownload(input: {
    name: string;
    version: string;
    platform: string;
    user: AuthUser | null;
  }) {
    const item = this.items.get(input.name);
    if (!item) return;
    item.downloads_count += 1;
    this.auditLogs.unshift({
      id: randomUUID(),
      actor_id: input.user?.id ?? null,
      actor_name: input.user?.username ?? 'anonymous',
      org_id: item.org_id,
      action: 'download',
      target_type: 'item_version',
      target_id: `${input.name}@${input.version}`,
      metadata: { platform: input.platform },
      created_at: new Date().toISOString(),
    });
  }

  async updateItemStatus(input: {
    name: string;
    status: 'approved' | 'revoked' | 'pending';
    reason?: string;
    actor: AuthUser;
  }) {
    const item = this.items.get(input.name);
    if (!item) return null;
    item.status = input.status;
    item.updated_at = new Date().toISOString();

    this.auditLogs.unshift({
      id: randomUUID(),
      actor_id: input.actor.id,
      actor_name: input.actor.username,
      org_id: item.org_id,
      action: input.status === 'revoked' ? 'revoke' : 'approve',
      target_type: 'item',
      target_id: item.name,
      metadata: { status: input.status, reason: input.reason ?? '' },
      created_at: new Date().toISOString(),
    });
    return item;
  }

  async getOrgBySlug(slug: string, user: AuthUser | null) {
    const org = this.orgs.get(slug);
    if (!org) return null;
    if (user?.role === 'admin' || (user && org.memberIds.includes(user.id))) {
      return org;
    }
    return null;
  }

  async updateOrgPolicy(input: { slug: string; policy: OrgPolicy; actor: AuthUser }) {
    const org = this.orgs.get(input.slug);
    if (!org) return null;
    org.policy = input.policy;

    this.auditLogs.unshift({
      id: randomUUID(),
      actor_id: input.actor.id,
      actor_name: input.actor.username,
      org_id: org.id,
      action: 'policy_update',
      target_type: 'organisation',
      target_id: org.slug,
      metadata: { policy: input.policy },
      created_at: new Date().toISOString(),
    });
    return org;
  }

  async listAuditLogs(user: AuthUser, orgSlug?: string) {
    let logs = this.auditLogs;
    if (orgSlug) {
      const org = this.orgs.get(orgSlug);
      if (!org) return [];
      logs = logs.filter((l) => l.org_id === org.id);
    }
    if (user.role === 'admin') return logs;
    return logs.filter((l) => l.org_id && user.orgIds.includes(l.org_id));
  }

  async saveDraft(input: {
    ownerId: string;
    name: string;
    uaYaml: string;
    instructions: string;
    assets: Array<{ path: string; content: string }>;
    orgSlug?: string;
  }): Promise<DraftRecord> {
    const org = input.orgSlug ? this.orgs.get(input.orgSlug) : undefined;
    const key = `${input.ownerId}:${input.name}`;
    const existing = this.drafts.get(key);
    const record: DraftRecord = {
      id: existing?.id ?? randomUUID(),
      owner_id: input.ownerId,
      org_id: org?.id ?? null,
      name: input.name,
      ua_yaml: input.uaYaml,
      instructions: input.instructions,
      assets: input.assets,
      updated_at: new Date().toISOString(),
    };
    this.drafts.set(key, record);
    return record;
  }

  async listDrafts(ownerId: string) {
    return Array.from(this.drafts.values()).filter((d) => d.owner_id === ownerId);
  }

  async getKnownPackageVersions() {
    const map: Record<string, string[]> = {};
    for (const [name, vers] of this.versions.entries()) {
      map[name] = vers.map((v) => v.version);
    }
    return map;
  }
}
