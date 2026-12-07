import { buildApp } from './app.js';
import { InMemoryCatalogStore } from './store/memoryStore.js';
import { SupabaseCatalogStore } from './store/supabaseStore.js';

const port = Number(process.env.PORT ?? 3001);
const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const rateLimitMax = Number(process.env.RATE_LIMIT_MAX ?? 100);

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseStore =
  supabaseUrl && supabaseServiceKey
    ? new SupabaseCatalogStore(supabaseUrl, supabaseServiceKey)
    : null;

const app = await buildApp({
  store: supabaseStore ?? new InMemoryCatalogStore(true),
  corsOrigins,
  rateLimitMax,
  verifyToken: supabaseStore
    ? (token) => supabaseStore.verifyBearerToken(token)
    : undefined,
});

await app.listen({ port, host: '0.0.0.0' });
console.log(
  `KDesk-Catalog API listening on http://0.0.0.0:${port} (${
    supabaseStore ? 'Supabase' : 'InMemory'
  } store)`
);
