import { createClient, type QueryParams, type SanityClient } from '@sanity/client';

function readEnv(viteVal: string | undefined, key: string): string {
  if (typeof viteVal === 'string' && viteVal.trim().length > 0) {
    return viteVal.trim();
  }
  const procVal = typeof process !== 'undefined' ? process.env[key] : undefined;
  return typeof procVal === 'string' ? procVal.trim() : '';
}

const rawProjectId = readEnv(import.meta.env.PUBLIC_SANITY_PROJECT_ID, 'PUBLIC_SANITY_PROJECT_ID');
const rawDataset = readEnv(import.meta.env.PUBLIC_SANITY_DATASET, 'PUBLIC_SANITY_DATASET') || 'production';
const rawApiVersion = readEnv(import.meta.env.PUBLIC_SANITY_API_VERSION, 'PUBLIC_SANITY_API_VERSION') || '2025-02-01';

export const SANITY_PROJECT_ID = rawProjectId;
export const SANITY_DATASET = rawDataset || 'production';
export const SANITY_API_VERSION = rawApiVersion || '2025-02-01';

export const isSanityConfigured =
  SANITY_PROJECT_ID.length > 0 && SANITY_PROJECT_ID !== 'your_sanity_project_id';

const DEFAULT_DEV_CACHE_TTL_MS = 5 * 60 * 1000;
const DEV_FETCH_CACHE_KEY = '__iwwtSanityDevFetchCache';

interface DevFetchCacheEntry {
  promise: Promise<unknown>;
  expiresAt: number;
}

function readRuntimeFlag(viteVal: unknown, key: string): string {
  if (typeof viteVal === 'string' && viteVal.trim().length > 0) {
    return viteVal.trim();
  }
  const procVal = typeof process !== 'undefined' ? process.env[key] : undefined;
  return typeof procVal === 'string' ? procVal.trim() : '';
}

function getPreviewToken(): string {
  return (
    readRuntimeFlag(import.meta.env.SANITY_API_READ_TOKEN, 'SANITY_API_READ_TOKEN') ||
    readRuntimeFlag(import.meta.env.SANITY_READ_TOKEN, 'SANITY_READ_TOKEN') ||
    readRuntimeFlag(import.meta.env.SANITY_VIEWER_TOKEN, 'SANITY_VIEWER_TOKEN') ||
    readRuntimeFlag(import.meta.env.PUBLIC_SANITY_TOKEN, 'PUBLIC_SANITY_TOKEN')
  );
}

/**
 * Allows bypassing the in-memory DEV cache and CDN (`SANITY_DEV_NOCACHE=1`)
 * when immediate live Sanity Studio verification is desired.
 */
export function isDevCacheBypassed(): boolean {
  if (!import.meta.env.DEV) return false;
  const flag = readRuntimeFlag(import.meta.env.SANITY_DEV_NOCACHE, 'SANITY_DEV_NOCACHE').toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes' || flag === 'on';
}

/**
 * Configurable DEV cache TTL in milliseconds (defaults to 5 minutes).
 */
export function getDevCacheTtlMs(): number {
  const raw = readRuntimeFlag(import.meta.env.SANITY_DEV_CACHE_TTL_MS, 'SANITY_DEV_CACHE_TTL_MS');
  if (!raw) return DEFAULT_DEV_CACHE_TTL_MS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DEV_CACHE_TTL_MS;
}

function getDevFetchCache(): Map<string, DevFetchCacheEntry> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[DEV_FETCH_CACHE_KEY] instanceof Map)) {
    g[DEV_FETCH_CACHE_KEY] = new Map<string, DevFetchCacheEntry>();
  }
  return g[DEV_FETCH_CACHE_KEY] as Map<string, DevFetchCacheEntry>;
}

/**
 * Clears all DEV in-memory Sanity caches stored on `globalThis`.
 */
export function clearSanityDevCache(): void {
  const g = globalThis as Record<string, unknown>;
  if (g[DEV_FETCH_CACHE_KEY] instanceof Map) {
    (g[DEV_FETCH_CACHE_KEY] as Map<string, unknown>).clear();
  }
  if (g.__iwwtSanityDevQueryCache instanceof Map) {
    (g.__iwwtSanityDevQueryCache as Map<string, unknown>).clear();
  }
}

function stableSerializeParams(params: QueryParams): string {
  const keys = Object.keys(params).sort();
  if (keys.length === 0) return '{}';
  const sorted: Record<string, unknown> = {};
  for (const k of keys) {
    sorted[k] = params[k];
  }
  return JSON.stringify(sorted);
}

let cachedOriginClient: SanityClient | null = null;
let cachedCdnClient: SanityClient | null = null;

/**
 * Returns a configured Sanity client:
 * - Production (`astro build`): `useCdn: false` + `published` perspective so builds always pull fresh origin data.
 * - Development (`astro dev`): `useCdn: true` for fast reads unless a preview token or `SANITY_DEV_NOCACHE=1` is set.
 */
export function getSanityClient(): SanityClient {
  if (!isSanityConfigured) {
    throw new Error(
      'Missing PUBLIC_SANITY_PROJECT_ID. Copy PUBLIC_SANITY_PROJECT_ID and PUBLIC_SANITY_DATASET into web/.env from studio/.env.'
    );
  }

  const previewToken = getPreviewToken();
  const useCdn = Boolean(import.meta.env.DEV && !previewToken && !isDevCacheBypassed());

  if (useCdn) {
    if (!cachedCdnClient) {
      cachedCdnClient = createClient({
        projectId: SANITY_PROJECT_ID,
        dataset: SANITY_DATASET,
        apiVersion: SANITY_API_VERSION,
        useCdn: true,
        perspective: 'published',
      });
    }
    return cachedCdnClient;
  }

  if (!cachedOriginClient) {
    cachedOriginClient = createClient({
      projectId: SANITY_PROJECT_ID,
      dataset: SANITY_DATASET,
      apiVersion: SANITY_API_VERSION,
      useCdn: false,
      perspective: 'published',
      ...(previewToken ? { token: previewToken } : {}),
    });
  }

  return cachedOriginClient;
}

/**
 * Typed GROQ fetch wrapper for Astro SSG builds and cached/deduplicated `astro dev` reads.
 */
export async function sanityFetch<T>(query: string, params: QueryParams = {}): Promise<T> {
  const client = getSanityClient();

  if (!import.meta.env.DEV || isDevCacheBypassed()) {
    return client.fetch<T>(query, params);
  }

  const cache = getDevFetchCache();
  const cacheKey = `${SANITY_PROJECT_ID}:${SANITY_DATASET}:${query}:${stableSerializeParams(params)}`;
  const now = Date.now();
  const existing = cache.get(cacheKey);

  if (existing && existing.expiresAt > now) {
    return existing.promise as Promise<T>;
  }

  const promise = client.fetch<T>(query, params).catch((err) => {
    cache.delete(cacheKey);
    throw err;
  });

  cache.set(cacheKey, {
    promise,
    expiresAt: now + getDevCacheTtlMs(),
  });

  return promise;
}
