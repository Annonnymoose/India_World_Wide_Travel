import { createClient, type QueryParams, type SanityClient } from '@sanity/client';

const rawProjectId =
  import.meta.env.PUBLIC_SANITY_PROJECT_ID ||
  (typeof process !== 'undefined' ? process.env.PUBLIC_SANITY_PROJECT_ID : undefined) ||
  '';

const rawDataset =
  import.meta.env.PUBLIC_SANITY_DATASET ||
  (typeof process !== 'undefined' ? process.env.PUBLIC_SANITY_DATASET : undefined) ||
  'production';

const rawApiVersion =
  import.meta.env.PUBLIC_SANITY_API_VERSION ||
  (typeof process !== 'undefined' ? process.env.PUBLIC_SANITY_API_VERSION : undefined) ||
  '2025-02-01';

export const SANITY_PROJECT_ID = rawProjectId.trim();
export const SANITY_DATASET = rawDataset.trim() || 'production';
export const SANITY_API_VERSION = rawApiVersion.trim() || '2025-02-01';

export const isSanityConfigured =
  SANITY_PROJECT_ID.length > 0 && SANITY_PROJECT_ID !== 'your_sanity_project_id';

let cachedClient: SanityClient | null = null;

/**
 * Returns a configured Sanity client using `useCdn: false` and `published` perspective
 * so static SSG builds triggered by Sanity publish webhooks always pull fresh content.
 */
export function getSanityClient(): SanityClient {
  if (!isSanityConfigured) {
    throw new Error(
      'Missing PUBLIC_SANITY_PROJECT_ID. Copy PUBLIC_SANITY_PROJECT_ID and PUBLIC_SANITY_DATASET into web/.env from studio/.env.'
    );
  }

  if (!cachedClient) {
    cachedClient = createClient({
      projectId: SANITY_PROJECT_ID,
      dataset: SANITY_DATASET,
      apiVersion: SANITY_API_VERSION,
      useCdn: false,
      perspective: 'published',
    });
  }

  return cachedClient;
}

/**
 * Typed GROQ fetch wrapper for Astro SSG pages and components.
 */
export async function sanityFetch<T>(query: string, params: QueryParams = {}): Promise<T> {
  const client = getSanityClient();
  return client.fetch<T>(query, params);
}
