import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {
  BASE_URL,
  CACHE_DIR,
  HTML_CACHE_DIR,
  MAX_RETRIES,
  POLITE_DELAY_MS,
} from './config.js'
import type { ImageValidationResult } from './types.js'

export interface CachedHtmlResponse {
  url: string
  finalUrl: string
  status: number
  fetchedAt: string
  html: string
  error?: string
}

const IMAGE_CACHE_FILE = path.join(CACHE_DIR, 'image-validation.json')
const LEGACY_IMAGE_CACHE_FILE = path.join(CACHE_DIR, 'image-status-cache.json')
let imageCacheMap: Record<string, ImageValidationResult> | null = null
const inflightImageChecks = new Map<string, Promise<ImageValidationResult>>()

function ensureDirs(): void {
  fs.mkdirSync(HTML_CACHE_DIR, { recursive: true })
  fs.mkdirSync(CACHE_DIR, { recursive: true })
}

export function normalizeAbsoluteUrl(rawUrl: string, base: string = BASE_URL): string | null {
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) {
    return null
  }
  try {
    const resolved = new URL(trimmed, base)
    if (!resolved.pathname.startsWith('/blog')) {
      resolved.searchParams.delete('v')
    }
    resolved.hash = ''
    return resolved.toString()
  } catch {
    return null
  }
}

export function normalizePathname(rawUrlOrPath: string): string {
  try {
    const u = new URL(rawUrlOrPath, BASE_URL)
    let p = u.pathname
    if (p.length > 1 && p.endsWith('/')) {
      p = p.slice(0, -1)
    }
    if (u.pathname === '/blog' && u.searchParams.has('page')) {
      return `${p}?page=${u.searchParams.get('page')}`
    }
    return p || '/'
  } catch {
    return '/'
  }
}

function cachePathForUrl(url: string): string {
  const hash = crypto.createHash('sha1').update(url).digest('hex')
  return path.join(HTML_CACHE_DIR, `${hash}.json`)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function safeCancelBody(res: Response): Promise<void> {
  try {
    if (res.body && !res.bodyUsed) {
      await res.body.cancel()
    }
  } catch {
    // Ignore cancellation errors on closed/aborted streams
  }
}

export async function fetchHtmlCached(
  rawUrl: string,
  options: { refresh?: boolean } = {}
): Promise<CachedHtmlResponse> {
  ensureDirs()
  const url = normalizeAbsoluteUrl(rawUrl) ?? rawUrl
  const filePath = cachePathForUrl(url)

  if (!options.refresh && fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8')
      const parsed = JSON.parse(raw) as CachedHtmlResponse
      if (parsed.status === 200 && parsed.html) {
        return parsed
      }
    } catch {
      // Cache corrupt; refetch
    }
  }

  let lastStatus = 0
  let lastError = ''

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await sleep(POLITE_DELAY_MS * attempt)

      const res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(20_000),
        headers: {
          'User-Agent': 'IWWT-MigrationCrawler/1.0 (+https://www.indiaworldwidetravel.com)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
        },
      })
      lastStatus = res.status

      if (res.status === 429 || res.status >= 500) {
        await safeCancelBody(res)
        lastError = `HTTP ${res.status}`
        await sleep(600 * Math.pow(2, attempt))
        continue
      }

      const html = await res.text()
      const payload: CachedHtmlResponse = {
        url,
        finalUrl: res.url || url,
        status: res.status,
        fetchedAt: new Date().toISOString(),
        html,
      }
      fs.writeFileSync(filePath, JSON.stringify(payload), 'utf-8')
      return payload
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
      await sleep(600 * Math.pow(2, attempt))
    }
  }

  const failedPayload: CachedHtmlResponse = {
    url,
    finalUrl: url,
    status: lastStatus || 0,
    fetchedAt: new Date().toISOString(),
    html: '',
    error: lastError || 'Fetch failed after retries',
  }
  fs.writeFileSync(filePath, JSON.stringify(failedPayload), 'utf-8')
  return failedPayload
}

function loadImageCache(): Record<string, ImageValidationResult> {
  if (imageCacheMap) return imageCacheMap
  ensureDirs()
  const loaded: Record<string, ImageValidationResult> = {}

  for (const candidate of [LEGACY_IMAGE_CACHE_FILE, IMAGE_CACHE_FILE]) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as Record<
          string,
          ImageValidationResult
        >
        Object.assign(loaded, parsed)
      } catch {
        // Ignore corrupt cache
      }
    }
  }

  imageCacheMap = loaded
  return imageCacheMap
}

export function flushImageCache(): void {
  if (!imageCacheMap) return
  ensureDirs()
  fs.writeFileSync(IMAGE_CACHE_FILE, JSON.stringify(imageCacheMap, null, 2), 'utf-8')
}

async function probeImageOnce(
  rawUrl: string,
  normalized: string,
  timeoutMs: number
): Promise<ImageValidationResult> {
  let res = await fetch(normalized, {
    method: 'HEAD',
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'IWWT-MigrationCrawler/1.0',
    },
  })
  await safeCancelBody(res)

  // Fall back to GET only if HEAD returns 405/403; cancel response body immediately
  if (res.status === 405 || res.status === 403) {
    res = await fetch(normalized, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'IWWT-MigrationCrawler/1.0',
        Range: 'bytes=0-64',
      },
    })
    await safeCancelBody(res)
  }

  const rawContentType = res.headers.get('content-type') || undefined
  const ctLower = (rawContentType || '').toLowerCase()
  const hasImageExt = /\.(webp|jpe?g|png|gif|avif|svg)(?:$|\?)/i.test(normalized)
  const isImageType =
    ctLower.startsWith('image/') ||
    ctLower.includes('octet-stream') ||
    (!ctLower && hasImageExt)

  const ok = res.ok && isImageType
  const error = ok
    ? undefined
    : !res.ok
      ? `HTTP ${res.status}`
      : `Rejected non-image content-type: ${rawContentType || 'none'}`

  return {
    url: rawUrl,
    normalizedUrl: normalized,
    ok,
    status: res.status,
    contentType: rawContentType,
    error,
  }
}

export async function validateImageUrl(rawUrl: string): Promise<ImageValidationResult> {
  const normalized = normalizeAbsoluteUrl(rawUrl)
  if (!normalized) {
    return {
      url: rawUrl,
      normalizedUrl: rawUrl,
      ok: false,
      status: 0,
      error: 'Invalid or non-HTTP image URL',
    }
  }

  const cache = loadImageCache()
  const cached = cache[normalized]
  // Reuse cached responses with a real HTTP status; always retry transient status === 0 failures
  if (cached && cached.status !== 0) {
    return cached
  }

  const existingInflight = inflightImageChecks.get(normalized)
  if (existingInflight) {
    return existingInflight
  }

  const task = (async (): Promise<ImageValidationResult> => {
    try {
      try {
        const first = await probeImageOnce(rawUrl, normalized, 10_000)
        cache[normalized] = first
        return first
      } catch (firstErr) {
        // Retry once with a fresh 20s timeout on transient timeout / network reset (status 0)
        await sleep(600)
        try {
          const retried = await probeImageOnce(rawUrl, normalized, 20_000)
          cache[normalized] = retried
          return retried
        } catch (retryErr) {
          const errMsg = retryErr instanceof Error ? retryErr.message : String(firstErr)
          const failed: ImageValidationResult = {
            url: rawUrl,
            normalizedUrl: normalized,
            ok: false,
            status: 0,
            error: errMsg,
          }
          cache[normalized] = failed
          return failed
        }
      }
    } finally {
      inflightImageChecks.delete(normalized)
    }
  })()

  inflightImageChecks.set(normalized, task)
  return task
}
