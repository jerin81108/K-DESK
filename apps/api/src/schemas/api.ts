import { z } from 'zod';
import { BUNDLE_LIMITS, CAPABILITIES, isSafeRelativePath } from '@kdesk/core';

export const AssetInputSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(256)
    .refine(isSafeRelativePath, 'Asset path must be relative without traversal'),
  content: z.string().max(BUNDLE_LIMITS.maxFileBytes),
});

export const BundlePayloadSchema = z.object({
  uaYaml: z.string().min(1).max(BUNDLE_LIMITS.maxYamlBytes),
  instructions: z.string().min(1).max(BUNDLE_LIMITS.maxInstructionsBytes),
  assets: z.array(AssetInputSchema).max(BUNDLE_LIMITS.maxFiles).default([]),
});

export const ValidateRequestSchema = BundlePayloadSchema.extend({
  targetPlatforms: z.array(z.string().min(1).max(40)).max(20).optional(),
});

export const TrustRequestSchema = BundlePayloadSchema;

export const ConvertRequestSchema = BundlePayloadSchema.extend({
  target: z.string().min(1).max(40),
  dryRun: z.boolean().default(false),
});

export const ImportRequestSchema = z.object({
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(256).refine(isSafeRelativePath, 'Unsafe path'),
        content: z.string().max(BUNDLE_LIMITS.maxFileBytes),
      })
    )
    .min(1)
    .max(BUNDLE_LIMITS.maxFiles),
  platform: z.string().min(1).max(40).optional(),
});

export const PublishItemRequestSchema = BundlePayloadSchema.extend({
  changelog: z.string().min(1).max(1000).default('Release'),
  visibility: z.enum(['public', 'private']).default('public'),
  orgSlug: z.string().min(2).max(64).optional(),
});

export const ItemsQuerySchema = z.object({
  q: z.string().max(120).optional(),
  type: z.enum(['agent', 'skill']).optional(),
  platform: z.string().max(40).optional(),
  tag: z.string().max(40).optional(),
  minTrust: z.coerce.number().int().min(0).max(100).optional(),
  orgSlug: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  offset: z.coerce.number().int().min(0).default(0),
});

export const AdminItemStatusSchema = z.object({
  status: z.enum(['approved', 'revoked', 'pending']),
  reason: z.string().max(500).optional(),
});

export const OrgPolicyUpdateSchema = z.object({
  blocked_capabilities: z.array(z.enum(CAPABILITIES)).max(16),
  min_trust_score: z.number().int().min(0).max(100).default(50),
  require_approval: z.boolean().default(false),
});

export const DraftSaveSchema = z.object({
  name: z.string().min(2).max(64),
  uaYaml: z.string().min(1).max(BUNDLE_LIMITS.maxYamlBytes),
  instructions: z.string().min(1).max(BUNDLE_LIMITS.maxInstructionsBytes),
  assets: z.array(AssetInputSchema).max(BUNDLE_LIMITS.maxFiles).default([]),
  orgSlug: z.string().max(64).optional(),
});

export const DownloadTrackSchema = z.object({
  version: z.string().min(1).max(40),
  platform: z.string().min(1).max(40),
});
