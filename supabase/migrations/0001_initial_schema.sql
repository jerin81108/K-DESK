-- KDesk-Catalog Initial Schema & Row Level Security (RLS)
-- Safe to run in Supabase SQL Editor or via `supabase db push`

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'maintainer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Organisations & Memberships
CREATE TABLE IF NOT EXISTS public.organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name TEXT NOT NULL,
  policy JSONB NOT NULL DEFAULT '{"blocked_capabilities": [], "min_trust_score": 50, "require_approval": false}'::jsonb,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.org_members (
  org_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'maintainer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, user_id)
);

-- 3. Catalog Items
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL CHECK (name ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  type TEXT NOT NULL CHECK (type IN ('agent', 'skill')),
  description TEXT NOT NULL,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT 'unknown',
  org_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'revoked')),
  latest_version TEXT NOT NULL,
  trust_score INTEGER NOT NULL DEFAULT 0 CHECK (trust_score >= 0 AND trust_score <= 100),
  platforms TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  downloads_count INTEGER NOT NULL DEFAULT 0,
  search_tsv TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(name, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(description, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(author_name, '')), 'C')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_search_tsv ON public.items USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_items_visibility_status ON public.items (visibility, status, trust_score DESC);
CREATE INDEX IF NOT EXISTS idx_items_org_id ON public.items (org_id);

-- 4. Immutable Item Versions
CREATE TABLE IF NOT EXISTS public.item_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  manifest JSONB NOT NULL,
  instructions TEXT NOT NULL,
  assets JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  trust_score INTEGER NOT NULL CHECK (trust_score >= 0 AND trust_score <= 100),
  trust_report JSONB NOT NULL,
  changelog TEXT NOT NULL DEFAULT 'Initial release',
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, version)
);

CREATE INDEX IF NOT EXISTS idx_item_versions_item_created ON public.item_versions (item_id, created_at DESC);

-- Enforce immutability of published versions at the database level
CREATE OR REPLACE FUNCTION public.prevent_item_version_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'item_versions rows are immutable; publish a new semver version instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_item_versions_immutable ON public.item_versions;
CREATE TRIGGER trg_item_versions_immutable
BEFORE UPDATE OR DELETE ON public.item_versions
FOR EACH ROW EXECUTE FUNCTION public.prevent_item_version_mutation();

-- 5. Tags & Join Table
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.item_tags (
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
);

-- 6. Downloads & Reviews
CREATE TABLE IF NOT EXISTS public.downloads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  platform TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, user_id)
);

-- 7. Audit Log
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL DEFAULT 'system',
  org_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('publish', 'download', 'approve', 'revoke', 'policy_update')),
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);

-- 8. Editor Drafts
CREATE TABLE IF NOT EXISTS public.drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  org_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  ua_yaml TEXT NOT NULL,
  instructions TEXT NOT NULL,
  assets JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =========================================================
-- ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- =========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.downloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drafts ENABLE ROW LEVEL SECURITY;

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.is_platform_admin(uid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = uid AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_org_member(target_org UUID, uid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.org_members WHERE org_id = target_org AND user_id = uid
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_org_admin(target_org UUID, uid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = target_org AND user_id = uid AND role IN ('maintainer', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Profiles policies
CREATE POLICY "profiles_public_read" ON public.profiles
  FOR SELECT USING (true);
CREATE POLICY "profiles_self_update" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_self_insert" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Organisations & members policies
CREATE POLICY "orgs_member_read" ON public.organisations
  FOR SELECT USING (
    public.is_org_member(id, auth.uid()) OR public.is_platform_admin(auth.uid())
  );
CREATE POLICY "orgs_admin_update" ON public.organisations
  FOR UPDATE USING (
    public.is_org_admin(id, auth.uid()) OR public.is_platform_admin(auth.uid())
  );
CREATE POLICY "orgs_auth_insert" ON public.organisations
  FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "org_members_read" ON public.org_members
  FOR SELECT USING (
    public.is_org_member(org_id, auth.uid()) OR public.is_platform_admin(auth.uid())
  );
CREATE POLICY "org_members_admin_manage" ON public.org_members
  FOR ALL USING (
    public.is_org_admin(org_id, auth.uid()) OR public.is_platform_admin(auth.uid())
  );

-- Items policies
CREATE POLICY "items_read_public_or_org" ON public.items
  FOR SELECT USING (
    (visibility = 'public' AND status = 'approved')
    OR author_id = auth.uid()
    OR (org_id IS NOT NULL AND public.is_org_member(org_id, auth.uid()))
    OR public.is_platform_admin(auth.uid())
  );

CREATE POLICY "items_insert_authenticated" ON public.items
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND author_id = auth.uid()
  );

CREATE POLICY "items_update_owner_or_admin" ON public.items
  FOR UPDATE USING (
    author_id = auth.uid()
    OR (org_id IS NOT NULL AND public.is_org_admin(org_id, auth.uid()))
    OR public.is_platform_admin(auth.uid())
  );

-- Item versions policies (inherits item visibility; immutable)
CREATE POLICY "item_versions_read" ON public.item_versions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = item_id AND (
        (i.visibility = 'public' AND i.status = 'approved')
        OR i.author_id = auth.uid()
        OR (i.org_id IS NOT NULL AND public.is_org_member(i.org_id, auth.uid()))
        OR public.is_platform_admin(auth.uid())
      )
    )
  );

CREATE POLICY "item_versions_insert_owner" ON public.item_versions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = item_id AND (
        i.author_id = auth.uid()
        OR (i.org_id IS NOT NULL AND public.is_org_admin(i.org_id, auth.uid()))
      )
    )
  );

-- Tags & item_tags
CREATE POLICY "tags_public_read" ON public.tags FOR SELECT USING (true);
CREATE POLICY "tags_auth_insert" ON public.tags FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "item_tags_public_read" ON public.item_tags FOR SELECT USING (true);
CREATE POLICY "item_tags_auth_insert" ON public.item_tags FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Downloads & Reviews
CREATE POLICY "downloads_insert_any" ON public.downloads FOR INSERT WITH CHECK (true);
CREATE POLICY "downloads_read_own_or_admin" ON public.downloads
  FOR SELECT USING (user_id = auth.uid() OR public.is_platform_admin(auth.uid()));

CREATE POLICY "reviews_public_read" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "reviews_auth_upsert" ON public.reviews
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Audit logs (admins & org admins only)
CREATE POLICY "audit_logs_admin_read" ON public.audit_logs
  FOR SELECT USING (
    public.is_platform_admin(auth.uid())
    OR (org_id IS NOT NULL AND public.is_org_admin(org_id, auth.uid()))
  );
CREATE POLICY "audit_logs_auth_insert" ON public.audit_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Drafts (private to owner)
CREATE POLICY "drafts_owner_all" ON public.drafts
  FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- Storage bucket for UA bundles (run in Supabase SQL)
INSERT INTO storage.buckets (id, name, public)
VALUES ('ua-bundles', 'ua-bundles', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "ua_bundles_auth_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'ua-bundles');
CREATE POLICY "ua_bundles_owner_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'ua-bundles' AND auth.uid() IS NOT NULL);
