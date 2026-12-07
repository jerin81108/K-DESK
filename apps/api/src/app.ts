import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import {
  BUNDLE_LIMITS,
  defaultRegistry,
  runDoctor,
  runTrustChecks,
  validateInMemoryBundle,
  type UADefinition,
} from '@kdesk/core';
import {
  AdminItemStatusSchema,
  ConvertRequestSchema,
  DownloadTrackSchema,
  DraftSaveSchema,
  ImportRequestSchema,
  ItemsQuerySchema,
  OrgPolicyUpdateSchema,
  PublishItemRequestSchema,
  TrustRequestSchema,
  ValidateRequestSchema,
} from './schemas/api.js';
import { buildOpenApiSpec } from './openapi.js';
import { InMemoryCatalogStore } from './store/memoryStore.js';
import type { AuthUser, CatalogStore } from './store/types.js';

export interface BuildAppOptions {
  store?: CatalogStore;
  corsOrigins?: string[];
  rateLimitMax?: number;
  verifyToken?: (token: string) => Promise<AuthUser | null>;
}

function buildDefinitionFromBundle(
  bundle: ReturnType<typeof validateInMemoryBundle>,
  instructions: string,
  assets: Array<{ path: string; content: string }>
): UADefinition | null {
  if (!bundle.valid || !bundle.manifest) return null;
  const encoder = new TextEncoder();
  return {
    manifest: bundle.manifest,
    instructions,
    assets: assets.map((a) => ({
      path: a.path,
      content: a.content,
      sizeBytes: encoder.encode(a.content).byteLength,
    })),
  };
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    bodyLimit: BUNDLE_LIMITS.maxTotalBytes + 256 * 1024,
  });

  const store = options.store ?? new InMemoryCatalogStore();
  const allowedOrigins = options.corsOrigins ?? ['http://localhost:5173'];

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error('Origin not allowed by CORS policy'), false);
      }
    },
    credentials: true,
  });

  await app.register(rateLimit, {
    max: options.rateLimitMax ?? 100,
    timeWindow: '1 minute',
  });

  async function resolveUser(req: FastifyRequest): Promise<AuthUser | null> {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return null;
    const token = auth.slice(7).trim();
    if (!token || !options.verifyToken) return null;
    return options.verifyToken(token);
  }

  app.get('/health', async () => ({ ok: true, service: 'kdesk-api', version: '1.0.0' }));

  app.get('/v1/openapi.json', async () => buildOpenApiSpec());

  app.get('/v1/platforms', async () => ({
    platforms: defaultRegistry.listPlatforms(),
  }));

  app.post('/v1/validate', async (req, reply) => {
    const parsed = ValidateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_REQUEST',
        issues: parsed.error.issues,
      });
    }

    const { uaYaml, instructions, assets, targetPlatforms } = parsed.data;
    const bundle = validateInMemoryBundle({ uaYaml, instructions, assets });
    const def = buildDefinitionFromBundle(bundle, instructions, assets);
    const knownPackages = await store.getKnownPackageVersions();
    const doctor = def ? runDoctor(def, { knownPackages, targetPlatforms }) : null;

    const issues = [...bundle.issues, ...(doctor ? doctor.issues : [])];
    const valid = bundle.valid && Boolean(doctor?.healthy);

    return {
      valid,
      manifest: bundle.manifest ?? null,
      totalBytes: bundle.totalBytes,
      doctor,
      issues,
    };
  });

  app.post('/v1/trust', async (req, reply) => {
    const parsed = TrustRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_REQUEST',
        issues: parsed.error.issues,
      });
    }

    const { uaYaml, instructions, assets } = parsed.data;
    const bundle = validateInMemoryBundle({ uaYaml, instructions, assets });
    const def = buildDefinitionFromBundle(bundle, instructions, assets);
    if (!def) {
      return reply.status(422).send({
        error: 'INVALID_BUNDLE',
        issues: bundle.issues,
      });
    }

    const report = await runTrustChecks(def, { rawYaml: uaYaml });
    return report;
  });

  app.post('/v1/convert', async (req, reply) => {
    const parsed = ConvertRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_REQUEST',
        issues: parsed.error.issues,
      });
    }

    const { uaYaml, instructions, assets, target, dryRun } = parsed.data;
    const bundle = validateInMemoryBundle({ uaYaml, instructions, assets });
    const def = buildDefinitionFromBundle(bundle, instructions, assets);
    if (!def) {
      return reply.status(422).send({
        error: 'INVALID_BUNDLE',
        issues: bundle.issues,
      });
    }

    try {
      const converted = defaultRegistry.convert(def, target);
      return {
        ...converted,
        dryRun,
      };
    } catch (err) {
      return reply.status(400).send({
        error: 'CONVERSION_ERROR',
        message: err instanceof Error ? err.message : 'Conversion failed',
      });
    }
  });

  app.post('/v1/import', async (req, reply) => {
    const parsed = ImportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_REQUEST',
        issues: parsed.error.issues,
      });
    }

    try {
      const imported = defaultRegistry.importFromFiles(
        parsed.data.files,
        parsed.data.platform
      );
      return imported;
    } catch (err) {
      return reply.status(422).send({
        error: 'IMPORT_FAILED',
        message: err instanceof Error ? err.message : 'Failed to import platform config',
      });
    }
  });

  app.get('/v1/items', async (req, reply) => {
    const parsed = ItemsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_QUERY',
        issues: parsed.error.issues,
      });
    }

    const user = await resolveUser(req);
    return store.listItems(parsed.data, user);
  });

  app.get<{ Params: { name: string } }>('/v1/items/:name', async (req, reply) => {
    const user = await resolveUser(req);
    const found = await store.getItemByName(req.params.name, user);
    if (!found) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Catalog item not found' });
    }
    return found;
  });

  app.get<{ Params: { name: string; ver: string } }>(
    '/v1/items/:name/versions/:ver',
    async (req, reply) => {
      const user = await resolveUser(req);
      const found = await store.getItemVersion(req.params.name, req.params.ver, user);
      if (!found) {
        return reply
          .status(404)
          .send({ error: 'NOT_FOUND', message: 'Item version not found' });
      }
      return found;
    }
  );

  app.post('/v1/items', async (req, reply) => {
    const user = await resolveUser(req);
    if (!user) {
      return reply
        .status(401)
        .send({ error: 'UNAUTHORIZED', message: 'Authentication required to publish' });
    }

    const parsed = PublishItemRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'INVALID_REQUEST',
        issues: parsed.error.issues,
      });
    }

    const { uaYaml, instructions, assets, changelog, visibility, orgSlug } = parsed.data;
    const bundle = validateInMemoryBundle({ uaYaml, instructions, assets });
    const def = buildDefinitionFromBundle(bundle, instructions, assets);
    if (!def) {
      return reply.status(422).send({
        error: 'VALIDATION_FAILED',
        issues: bundle.issues,
      });
    }

    const knownPackages = await store.getKnownPackageVersions();
    const doctor = runDoctor(def, { knownPackages });
    if (!doctor.healthy) {
      return reply.status(422).send({
        error: 'DOCTOR_FAILED',
        doctor,
      });
    }

    const trustReport = await runTrustChecks(def, { rawYaml: uaYaml });
    if (trustReport.criticalFailed) {
      return reply.status(422).send({
        error: 'TRUST_CRITICAL_FAILED',
        message: 'Critical trust check failed; publishing is blocked',
        trustReport,
      });
    }

    const pub = await store.publishVersion({
      user,
      manifest: def.manifest,
      instructions: def.instructions,
      assets: def.assets,
      trustReport,
      changelog,
      visibility,
      orgSlug,
    });

    if (!pub.ok) {
      return reply.status(pub.statusCode).send({
        error: pub.code,
        message: pub.message,
      });
    }

    return reply.status(201).send(pub);
  });

  app.post<{ Params: { name: string } }>(
    '/v1/items/:name/download',
    async (req, reply) => {
      const parsed = DownloadTrackSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'INVALID_REQUEST', issues: parsed.error.issues });
      }
      const user = await resolveUser(req);
      await store.trackDownload({
        name: req.params.name,
        version: parsed.data.version,
        platform: parsed.data.platform,
        user,
      });
      return { ok: true };
    }
  );

  app.patch<{ Params: { name: string } }>(
    '/v1/admin/items/:name/status',
    async (req, reply) => {
      const user = await resolveUser(req);
      if (!user || (user.role !== 'admin' && user.role !== 'maintainer')) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Admin or maintainer role required' });
      }
      const parsed = AdminItemStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'INVALID_REQUEST', issues: parsed.error.issues });
      }
      const updated = await store.updateItemStatus({
        name: req.params.name,
        status: parsed.data.status,
        reason: parsed.data.reason,
        actor: user,
      });
      if (!updated) {
        return reply.status(404).send({ error: 'NOT_FOUND' });
      }
      return { item: updated };
    }
  );

  app.get('/v1/admin/audit-logs', async (req, reply) => {
    const user = await resolveUser(req);
    if (!user || (user.role !== 'admin' && user.role !== 'maintainer')) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Admin or maintainer role required' });
    }
    const orgSlug = (req.query as { orgSlug?: string }).orgSlug;
    const logs = await store.listAuditLogs(user, orgSlug);
    return { logs };
  });

  app.get<{ Params: { slug: string } }>('/v1/orgs/:slug', async (req, reply) => {
    const user = await resolveUser(req);
    const org = await store.getOrgBySlug(req.params.slug, user);
    if (!org) {
      return reply.status(404).send({ error: 'NOT_FOUND' });
    }
    return { org };
  });

  app.patch<{ Params: { slug: string } }>('/v1/orgs/:slug/policy', async (req, reply) => {
    const user = await resolveUser(req);
    if (!user || (user.role !== 'admin' && user.role !== 'maintainer')) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Admin or maintainer role required' });
    }
    const parsed = OrgPolicyUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'INVALID_REQUEST', issues: parsed.error.issues });
    }
    const updated = await store.updateOrgPolicy({
      slug: req.params.slug,
      policy: parsed.data,
      actor: user,
    });
    if (!updated) {
      return reply.status(404).send({ error: 'NOT_FOUND' });
    }
    return { org: updated };
  });

  app.post('/v1/drafts', async (req, reply) => {
    const user = await resolveUser(req);
    if (!user) {
      return reply.status(401).send({ error: 'UNAUTHORIZED' });
    }
    const parsed = DraftSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'INVALID_REQUEST', issues: parsed.error.issues });
    }
    const draft = await store.saveDraft({
      ownerId: user.id,
      ...parsed.data,
    });
    return reply.status(201).send({ draft });
  });

  app.get('/v1/drafts', async (req, reply) => {
    const user = await resolveUser(req);
    if (!user) {
      return reply.status(401).send({ error: 'UNAUTHORIZED' });
    }
    const drafts = await store.listDrafts(user.id);
    return { drafts };
  });

  return app;
}
