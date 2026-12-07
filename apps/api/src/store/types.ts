import type { Capability, TrustReport, UAManifest } from '@kdesk/core';

export type UserRole = 'member' | 'maintainer' | 'admin';

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  orgIds: string[];
}

export interface OrgPolicy {
  blocked_capabilities: Capability[];
  min_trust_score: number;
  require_approval: boolean;
}

export interface OrgRecord {
  id: string;
  slug: string;
  name: string;
  policy: OrgPolicy;
  memberIds: string[];
}

export interface ItemVersionRecord {
  id: string;
  item_id: string;
  version: string;
  manifest: UAManifest;
  instructions: string;
  assets: Array<{ path: string; content: string; sizeBytes: number }>;
  content_hash: string;
  trust_score: number;
  trust_report: TrustReport;
  changelog: string;
  published_by: string;
  created_at: string;
}

export interface CatalogItemRecord {
  id: string;
  name: string;
  type: 'agent' | 'skill';
  description: string;
  author_id: string;
  author_name: string;
  org_id: string | null;
  org_slug?: string | null;
  visibility: 'public' | 'private';
  status: 'pending' | 'approved' | 'revoked';
  latest_version: string;
  trust_score: number;
  platforms: string[];
  tags: string[];
  downloads_count: number;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string | null;
  actor_name: string;
  org_id: string | null;
  action: 'publish' | 'download' | 'approve' | 'revoke' | 'policy_update';
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DraftRecord {
  id: string;
  owner_id: string;
  org_id: string | null;
  name: string;
  ua_yaml: string;
  instructions: string;
  assets: Array<{ path: string; content: string }>;
  updated_at: string;
}

export interface ItemsFilter {
  q?: string;
  type?: 'agent' | 'skill';
  platform?: string;
  tag?: string;
  minTrust?: number;
  orgSlug?: string;
  limit: number;
  offset: number;
}

export interface CatalogStore {
  listItems(
    filter: ItemsFilter,
    user: AuthUser | null
  ): Promise<{ items: CatalogItemRecord[]; total: number }>;

  getItemByName(
    name: string,
    user: AuthUser | null
  ): Promise<{
    item: CatalogItemRecord;
    versions: ItemVersionRecord[];
  } | null>;

  getItemVersion(
    name: string,
    version: string,
    user: AuthUser | null
  ): Promise<{
    item: CatalogItemRecord;
    version: ItemVersionRecord;
  } | null>;

  publishVersion(input: {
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
  >;

  trackDownload(input: {
    name: string;
    version: string;
    platform: string;
    user: AuthUser | null;
  }): Promise<void>;

  updateItemStatus(input: {
    name: string;
    status: 'approved' | 'revoked' | 'pending';
    reason?: string;
    actor: AuthUser;
  }): Promise<CatalogItemRecord | null>;

  getOrgBySlug(slug: string, user: AuthUser | null): Promise<OrgRecord | null>;

  updateOrgPolicy(input: {
    slug: string;
    policy: OrgPolicy;
    actor: AuthUser;
  }): Promise<OrgRecord | null>;

  listAuditLogs(user: AuthUser, orgSlug?: string): Promise<AuditLogRecord[]>;

  saveDraft(input: {
    ownerId: string;
    name: string;
    uaYaml: string;
    instructions: string;
    assets: Array<{ path: string; content: string }>;
    orgSlug?: string;
  }): Promise<DraftRecord>;

  listDrafts(ownerId: string): Promise<DraftRecord[]>;

  getKnownPackageVersions(): Promise<Record<string, string[]>>;
}
