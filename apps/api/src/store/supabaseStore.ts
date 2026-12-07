import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import semver from 'semver';
import type { TrustReport, UAManifest } from '@kdesk/core';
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

export class SupabaseCatalogStore implements CatalogStore {
  private client: SupabaseClient;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async verifyBearerToken(token: string): Promise<AuthUser | null> {
    const { data, error } = await this.client.auth.getUser(token);
    if (error || !data.user) return null;

    const { data: profile } = await this.client
      .from('profiles')
      .select('username, role')
      .eq('id', data.user.id)
      .maybeSingle();

    const { data: memberships } = await this.client
      .from('org_members')
      .select('org_id')
      .eq('user_id', data.user.id);

    return {
      id: data.user.id,
      username:
        profile?.username ??
        (data.user.user_metadata?.user_name as string | undefined) ??
        data.user.email ??
        'user',
      role: (profile?.role as AuthUser['role']) ?? 'member',
      orgIds: (memberships ?? []).map((m) => m.org_id as string),
    };
  }

  async listItems(
    filter: ItemsFilter,
    user: AuthUser | null
  ): Promise<{ items: CatalogItemRecord[]; total: number }> {
    let query = this.client
      .from('items')
      .select('*', { count: 'exact' })
      .order('trust_score', { ascending: false })
      .order('downloads_count', { ascending: false });

    if (filter.q && filter.q.trim().length > 0) {
      query = query.textSearch('search_tsv', filter.q.trim(), {
        type: 'websearch',
        config: 'english',
      });
    }
    if (filter.type) query = query.eq('type', filter.type);
    if (filter.platform) query = query.contains('platforms', [filter.platform]);
    if (typeof filter.minTrust === 'number') {
      query = query.gte('trust_score', filter.minTrust);
    }

    if (!user) {
      query = query.eq('visibility', 'public').eq('status', 'approved');
    } else if (user.role !== 'admin') {
      const orgFilter =
        user.orgIds.length > 0 ? `,org_id.in.(${user.orgIds.join(',')})` : '';
      query = query.or(
        `and(visibility.eq.public,status.eq.approved),author_id.eq.${user.id}${orgFilter}`
      );
    }

    query = query.range(filter.offset, filter.offset + filter.limit - 1);
    const { data, count, error } = await query;
    if (error) throw new Error(error.message);

    const items = ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      ...(row as unknown as CatalogItemRecord),
      tags: (row.tags as string[] | undefined) ?? [],
    }));

    return { items, total: count ?? items.length };
  }

  async getItemByName(name: string, user: AuthUser | null) {
    const { data: itemRow } = await this.client
      .from('items')
      .select('*')
      .eq('name', name)
      .maybeSingle();

    if (!itemRow) return null;
    const item = itemRow as unknown as CatalogItemRecord;
    const canSee =
      (item.visibility === 'public' && item.status === 'approved') ||
      user?.role === 'admin' ||
      (user && item.author_id === user.id) ||
      (item.org_id && user?.orgIds.includes(item.org_id));
    if (!canSee) return null;

    const { data: vers } = await this.client
      .from('item_versions')
      .select('*')
      .eq('item_id', item.id)
      .order('created_at', { ascending: false });

    return {
      item: { ...item, tags: item.tags ?? [] },
      versions: (vers ?? []) as unknown as ItemVersionRecord[],
    };
  }

  async getItemVersion(name: string, version: string, user: AuthUser | null) {
    const res = await this.getItemByName(name, user);
    if (!res) return null;
    const found = res.versions.find((v) => v.version === version);
    if (!found) return null;
    return { item: res.item, version: found };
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
  }) {
    let org: OrgRecord | null = null;
    if (input.orgSlug) {
      const { data: orgRow } = await this.client
        .from('organisations')
        .select('*')
        .eq('slug', input.orgSlug)
        .maybeSingle();
      if (!orgRow) {
        return {
          ok: false as const,
          statusCode: 404,
          code: 'ORG_NOT_FOUND',
          message: `Organisation "${input.orgSlug}" not found`,
        };
      }
      if (!input.user.orgIds.includes(orgRow.id as string) && input.user.role !== 'admin') {
        return {
          ok: false as const,
          statusCode: 403,
          code: 'NOT_ORG_MEMBER',
          message: `You are not a member of "${input.orgSlug}"`,
        };
      }
      org = {
        id: orgRow.id as string,
        slug: orgRow.slug as string,
        name: orgRow.name as string,
        policy: orgRow.policy as OrgPolicy,
        memberIds: [],
      };
      const blocked = input.manifest.capabilities.filter((c) =>
        org!.policy.blocked_capabilities.includes(c)
      );
      if (blocked.length > 0) {
        return {
          ok: false as const,
          statusCode: 403,
          code: 'ORG_POLICY_BLOCKED_CAPABILITY',
          message: `Organisation policy blocks capability: ${blocked.join(', ')}`,
        };
      }
      if (input.trustReport.score < org.policy.min_trust_score) {
        return {
          ok: false as const,
          statusCode: 403,
          code: 'ORG_POLICY_TRUST_TOO_LOW',
          message: `Trust score ${input.trustReport.score} is below org minimum ${org.policy.min_trust_score}`,
        };
      }
    }

    const { data: existingRow } = await this.client
      .from('items')
      .select('*')
      .eq('name', input.manifest.name)
      .maybeSingle();

    let itemId: string;
    if (existingRow) {
      if (existingRow.author_id !== input.user.id && input.user.role !== 'admin') {
        return {
          ok: false as const,
          statusCode: 403,
          code: 'FORBIDDEN_OWNER',
          message: `Package "${input.manifest.name}" is owned by another publisher`,
        };
      }
      if (!semver.gt(input.manifest.version, existingRow.latest_version as string)) {
        return {
          ok: false as const,
          statusCode: 409,
          code: 'SEMVER_BUMP_REQUIRED',
          message: `New version (${input.manifest.version}) must be strictly greater than latest (${existingRow.latest_version})`,
        };
      }
      itemId = existingRow.id as string;
      await this.client
        .from('items')
        .update({
          latest_version: input.manifest.version,
          description: input.manifest.description,
          trust_score: input.trustReport.score,
          platforms: input.manifest.targets_hint ?? existingRow.platforms,
          updated_at: new Date().toISOString(),
        })
        .eq('id', itemId);
    } else {
      const { data: inserted, error: insertErr } = await this.client
        .from('items')
        .insert({
          name: input.manifest.name,
          type: input.manifest.type,
          description: input.manifest.description,
          author_id: input.user.id,
          author_name: input.manifest.author,
          org_id: org?.id ?? null,
          visibility: input.visibility,
          status: org?.policy.require_approval ? 'pending' : 'approved',
          latest_version: input.manifest.version,
          trust_score: input.trustReport.score,
          platforms: input.manifest.targets_hint ?? ['claude-code', 'opencode', 'cursor'],
        })
        .select('*')
        .single();
      if (insertErr || !inserted) {
        return {
          ok: false as const,
          statusCode: 500,
          code: 'DB_ERROR',
          message: insertErr?.message ?? 'Failed to insert item',
        };
      }
      itemId = inserted.id as string;
    }

    const { data: verRow, error: verErr } = await this.client
      .from('item_versions')
      .insert({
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
      })
      .select('*')
      .single();

    if (verErr || !verRow) {
      return {
        ok: false as const,
        statusCode: 409,
        code: 'VERSION_CONFLICT',
        message: verErr?.message ?? 'Version already exists',
      };
    }

    await this.client.from('audit_logs').insert({
      actor_id: input.user.id,
      actor_name: input.user.username,
      org_id: org?.id ?? null,
      action: 'publish',
      target_type: 'item_version',
      target_id: `${input.manifest.name}@${input.manifest.version}`,
      metadata: {
        content_hash: input.trustReport.contentHash,
        trust_score: input.trustReport.score,
      },
    });

    const { data: finalItem } = await this.client
      .from('items')
      .select('*')
      .eq('id', itemId)
      .single();

    return {
      ok: true as const,
      item: { ...(finalItem as unknown as CatalogItemRecord), tags: input.manifest.tags },
      version: verRow as unknown as ItemVersionRecord,
    };
  }

  async trackDownload(input: {
    name: string;
    version: string;
    platform: string;
    user: AuthUser | null;
  }) {
    const { data: item } = await this.client
      .from('items')
      .select('id, org_id, downloads_count')
      .eq('name', input.name)
      .maybeSingle();
    if (!item) return;

    await this.client.from('downloads').insert({
      item_id: item.id,
      version: input.version,
      platform: input.platform,
      user_id: input.user?.id ?? null,
    });

    await this.client
      .from('items')
      .update({ downloads_count: ((item.downloads_count as number) ?? 0) + 1 })
      .eq('id', item.id);
  }

  async updateItemStatus(input: {
    name: string;
    status: 'approved' | 'revoked' | 'pending';
    reason?: string;
    actor: AuthUser;
  }) {
    const { data: item } = await this.client
      .from('items')
      .update({ status: input.status, updated_at: new Date().toISOString() })
      .eq('name', input.name)
      .select('*')
      .maybeSingle();

    if (!item) return null;
    await this.client.from('audit_logs').insert({
      actor_id: input.actor.id,
      actor_name: input.actor.username,
      org_id: item.org_id,
      action: input.status === 'revoked' ? 'revoke' : 'approve',
      target_type: 'item',
      target_id: input.name,
      metadata: { status: input.status, reason: input.reason ?? '' },
    });
    return item as unknown as CatalogItemRecord;
  }

  async getOrgBySlug(slug: string, user: AuthUser | null) {
    const { data: org } = await this.client
      .from('organisations')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (!org) return null;
    if (user?.role !== 'admin' && !(user && user.orgIds.includes(org.id as string))) {
      return null;
    }
    return {
      id: org.id as string,
      slug: org.slug as string,
      name: org.name as string,
      policy: org.policy as OrgPolicy,
      memberIds: [],
    };
  }

  async updateOrgPolicy(input: { slug: string; policy: OrgPolicy; actor: AuthUser }) {
    const { data: org } = await this.client
      .from('organisations')
      .update({ policy: input.policy, updated_at: new Date().toISOString() })
      .eq('slug', input.slug)
      .select('*')
      .maybeSingle();
    if (!org) return null;

    await this.client.from('audit_logs').insert({
      actor_id: input.actor.id,
      actor_name: input.actor.username,
      org_id: org.id,
      action: 'policy_update',
      target_type: 'organisation',
      target_id: input.slug,
      metadata: { policy: input.policy },
    });

    return {
      id: org.id as string,
      slug: org.slug as string,
      name: org.name as string,
      policy: org.policy as OrgPolicy,
      memberIds: [],
    };
  }

  async listAuditLogs(user: AuthUser, orgSlug?: string) {
    let query = this.client
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (orgSlug) {
      const { data: org } = await this.client
        .from('organisations')
        .select('id')
        .eq('slug', orgSlug)
        .maybeSingle();
      if (!org) return [];
      query = query.eq('org_id', org.id);
    } else if (user.role !== 'admin') {
      if (user.orgIds.length === 0) return [];
      query = query.in('org_id', user.orgIds);
    }

    const { data } = await query;
    return (data ?? []) as unknown as AuditLogRecord[];
  }

  async saveDraft(input: {
    ownerId: string;
    name: string;
    uaYaml: string;
    instructions: string;
    assets: Array<{ path: string; content: string }>;
    orgSlug?: string;
  }) {
    const { data } = await this.client
      .from('drafts')
      .insert({
        owner_id: input.ownerId,
        name: input.name,
        ua_yaml: input.uaYaml,
        instructions: input.instructions,
        assets: input.assets,
      })
      .select('*')
      .single();
    return data as unknown as DraftRecord;
  }

  async listDrafts(ownerId: string) {
    const { data } = await this.client
      .from('drafts')
      .select('*')
      .eq('owner_id', ownerId)
      .order('updated_at', { ascending: false });
    return (data ?? []) as unknown as DraftRecord[];
  }

  async getKnownPackageVersions() {
    const { data } = await this.client.from('items').select('name, latest_version');
    const map: Record<string, string[]> = {};
    for (const row of data ?? []) {
      map[row.name as string] = [row.latest_version as string];
    }
    return map;
  }
}
