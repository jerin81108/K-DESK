import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  AdminItemStatusSchema,
  ConvertRequestSchema,
  DraftSaveSchema,
  ImportRequestSchema,
  ItemsQuerySchema,
  OrgPolicyUpdateSchema,
  PublishItemRequestSchema,
  TrustRequestSchema,
  ValidateRequestSchema,
} from './schemas/api.js';

function schemaRef(schema: Parameters<typeof zodToJsonSchema>[0], name: string) {
  return zodToJsonSchema(schema, { name, $refStrategy: 'none' });
}

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'KDesk-Catalog API',
      version: '1.0.0',
      description:
        'Universal trust and compatibility layer for AI coding agents and skills.',
    },
    servers: [{ url: '/v1', description: 'Version 1 API' }],
    paths: {
      '/v1/validate': {
        post: {
          summary: 'Validate UA bundle schema and run doctor diagnostics',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(ValidateRequestSchema, 'ValidateRequest'),
              },
            },
          },
          responses: { '200': { description: 'Validation & doctor report' } },
        },
      },
      '/v1/trust': {
        post: {
          summary: 'Run trust checks, compute SHA-256 hash, and score 0-100',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(TrustRequestSchema, 'TrustRequest'),
              },
            },
          },
          responses: { '200': { description: 'Trust report' } },
        },
      },
      '/v1/convert': {
        post: {
          summary: 'Convert a UA bundle to a target AI platform format',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(ConvertRequestSchema, 'ConvertRequest'),
              },
            },
          },
          responses: { '200': { description: 'Converted files and lossy warnings' } },
        },
      },
      '/v1/import': {
        post: {
          summary: 'Auto-detect and convert platform config files into UA format',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(ImportRequestSchema, 'ImportRequest'),
              },
            },
          },
          responses: { '200': { description: 'Imported UA definition' } },
        },
      },
      '/v1/platforms': {
        get: {
          summary: 'List supported & planned platform adapters',
          responses: { '200': { description: 'Platform list with status badges' } },
        },
      },
      '/v1/items': {
        get: {
          summary: 'Search and filter catalog items',
          parameters: [
            {
              name: 'query',
              in: 'query',
              schema: schemaRef(ItemsQuerySchema, 'ItemsQuery'),
            },
          ],
          responses: { '200': { description: 'Paginated catalog items' } },
        },
        post: {
          summary: 'Publish a new item or immutable semver version (requires auth & trust pass)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(PublishItemRequestSchema, 'PublishItemRequest'),
              },
            },
          },
          responses: {
            '201': { description: 'Published version' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Org policy blocked publish' },
            '409': { description: 'Immutable version conflict or semver not bumped' },
            '422': { description: 'Validation or critical trust check failed' },
          },
        },
      },
      '/v1/items/{name}': {
        get: {
          summary: 'Get item details, immutable versions, and reviews',
          parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Item detail' }, '404': { description: 'Not found' } },
        },
      },
      '/v1/items/{name}/versions/{ver}': {
        get: {
          summary: 'Get a specific immutable version bundle',
          parameters: [
            { name: 'name', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'ver', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Version bundle' }, '404': { description: 'Not found' } },
        },
      },
      '/v1/admin/items/{name}/status': {
        patch: {
          summary: 'Approve or revoke a catalog item (admin/maintainer)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(AdminItemStatusSchema, 'AdminItemStatus'),
              },
            },
          },
          responses: { '200': { description: 'Updated item status' } },
        },
      },
      '/v1/orgs/{slug}/policy': {
        patch: {
          summary: 'Update organisation governance policy',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(OrgPolicyUpdateSchema, 'OrgPolicyUpdate'),
              },
            },
          },
          responses: { '200': { description: 'Updated org policy' } },
        },
      },
      '/v1/drafts': {
        post: {
          summary: 'Save a UA editor draft',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: schemaRef(DraftSaveSchema, 'DraftSave'),
              },
            },
          },
          responses: { '201': { description: 'Draft saved' } },
        },
      },
    },
  };
}
