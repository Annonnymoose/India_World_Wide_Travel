import fs from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'
import {
  BASE_URL,
  OUTPUT_DIR,
  SAMPLE_PATHS,
  SEED_URLS,
  resolveSitemapPath,
} from './config.js'
import { fetchHtmlCached, normalizeAbsoluteUrl, normalizePathname } from './http.js'
import type { DiscoveredUrl, Locale, TemplateKind } from './types.js'

const IGNORED_EXTENSIONS = /\.(jpg|jpeg|png|webp|gif|svg|pdf|css|js|xml|ico|woff2?)$/i
const IGNORED_PATH_PREFIXES = ['/sendtour', '/sendcontact', '/tailormadesend', '/cdn-cgi/']

export function classifyPath(rawPath: string): { locale: Locale; template: TemplateKind } {
  const clean = rawPath.split('?')[0] || '/'

  if (clean === '/' || clean === '') {
    return { locale: 'en', template: 'home' }
  }
  if (clean === '/es') {
    return { locale: 'es', template: 'home' }
  }

  const isEs = clean.startsWith('/es/')
  const locale: Locale = isEs ? 'es' : 'en'

  if (clean === '/india-tour-packages' || clean === '/es/paquetes-turisticos-india') {
    return { locale, template: 'categoryHub' }
  }
  if (clean.startsWith('/packages/') || clean.startsWith('/es/circuitos/') || clean.startsWith('/es/packages/')) {
    return { locale, template: 'categoryArchive' }
  }
  if (clean.startsWith('/package/') || clean.startsWith('/es/circuito/') || clean.startsWith('/es/package/')) {
    return { locale, template: 'tourPackage' }
  }
  if (clean.startsWith('/page/') || clean.startsWith('/es/pagina/')) {
    return { locale, template: 'staticPage' }
  }
  if (clean === '/customized-tour' || clean === '/es/tour-personalizado-india') {
    return { locale, template: 'customizedTour' }
  }
  if (clean === '/car-and-driver-services' || clean === '/es/alquiler-de-coche-con-chofer-india') {
    return { locale, template: 'carAndDriver' }
  }
  if (clean === '/testimonial' || clean === '/es/opiniones') {
    return { locale, template: 'testimonial' }
  }
  if (clean === '/faq' || clean === '/es/preguntas-frecuentes') {
    return { locale, template: 'faq' }
  }
  if (clean === '/blog' || clean === '/es/blog') {
    return { locale, template: 'blogHub' }
  }
  if (clean === '/photo-gallery' || clean === '/es/galeria-de-fotos') {
    return { locale, template: 'photoGallery' }
  }
  if (clean === '/videos' || clean === '/es/videos') {
    return { locale, template: 'videos' }
  }
  if (clean === '/contact-us' || clean === '/es/contacto') {
    return { locale, template: 'contact' }
  }

  return { locale, template: 'guidePost' }
}

function isEligibleSiteUrl(rawHref: string): boolean {
  const abs = normalizeAbsoluteUrl(rawHref)
  if (!abs) return false
  const parsed = new URL(abs)
  if (parsed.hostname !== new URL(BASE_URL).hostname) return false
  if (IGNORED_EXTENSIONS.test(parsed.pathname)) return false
  if (IGNORED_PATH_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) return false
  return true
}

function upsertDiscovered(
  map: Map<string, DiscoveredUrl>,
  rawUrlOrPath: string,
  source: DiscoveredUrl['source']
): void {
  if (!isEligibleSiteUrl(rawUrlOrPath)) return
  const abs = normalizeAbsoluteUrl(rawUrlOrPath)!
  const p = normalizePathname(abs)

  // Skip paginated ?page=N as standalone documents (we sweep their links in discovery)
  if (p.includes('?page=')) return

  if (!map.has(p)) {
    const { locale, template } = classifyPath(p)
    map.set(p, {
      url: abs.split('?')[0],
      path: p,
      locale,
      template,
      source,
    })
  }
}

function loadSitemapEntries(): string[] {
  const sitemapPath = resolveSitemapPath()
  if (!sitemapPath) {
    console.warn('[discover] No local sitemap JSON found; relying on live sweep + seeds.')
    return []
  }

  try {
    const raw = fs.readFileSync(sitemapPath, 'utf-8')
    const parsed = JSON.parse(raw) as Array<{ url?: string }>
    return parsed.map((item) => item.url).filter((u): u is string => Boolean(u))
  } catch (err) {
    console.warn(`[discover] Failed reading sitemap JSON (${sitemapPath}):`, err)
    return []
  }
}

async function sweepPageLinks(
  url: string,
  map: Map<string, DiscoveredUrl>,
  source: DiscoveredUrl['source']
): Promise<{ paginationLinks: string[] }> {
  const res = await fetchHtmlCached(url)
  if (res.status !== 200 || !res.html) {
    return { paginationLinks: [] }
  }

  const $ = cheerio.load(res.html)
  const paginationLinks: string[] = []

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')
    if (!href) return
    if (href.includes('?page=')) {
      const abs = normalizeAbsoluteUrl(href)
      if (abs) paginationLinks.push(abs)
      return
    }
    upsertDiscovered(map, href, source)
  })

  $('link[rel="alternate"][hreflang][href]').each((_, el) => {
    const href = $(el).attr('href')
    if (href) upsertDiscovered(map, href, 'hreflang')
  })

  return { paginationLinks }
}

export async function discoverUrls(options: { mode: 'sample' | 'full' }): Promise<DiscoveredUrl[]> {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  const urlMap = new Map<string, DiscoveredUrl>()

  // 1. Seed un-sitemapped EN + ES routes explicitly
  for (const seed of SEED_URLS) {
    upsertDiscovered(urlMap, `${BASE_URL}${seed.path === '/' ? '' : seed.path}`, 'seed')
  }

  if (options.mode === 'sample') {
    const sampleMap = new Map<string, DiscoveredUrl>()
    for (const p of SAMPLE_PATHS) {
      upsertDiscovered(sampleMap, `${BASE_URL}${p === '/' ? '' : p}`, 'seed')
    }
    const result = Array.from(sampleMap.values())
    fs.writeFileSync(path.join(OUTPUT_DIR, 'discovered-urls.json'), JSON.stringify(result, null, 2), 'utf-8')
    console.log(`[discover] Sample mode selected ${result.length} seed URLs.`)
    return result
  }

  // 2. Load attached sitemap JSON (489 EN URLs)
  const sitemapUrls = loadSitemapEntries()
  for (const url of sitemapUrls) {
    upsertDiscovered(urlMap, url, 'sitemap')
  }

  // 3. Sweep EN & ES homepages, category hubs, and blog pages (fixing sitemap blind spots)
  const sweepTargets = [
    `${BASE_URL}/`,
    `${BASE_URL}/es`,
    `${BASE_URL}/india-tour-packages`,
    `${BASE_URL}/es/paquetes-turisticos-india`,
    `${BASE_URL}/blog`,
    `${BASE_URL}/es/blog`,
  ]

  const paginationToVisit: string[] = []
  const paginationVisited = new Set<string>()
  for (const target of sweepTargets) {
    const { paginationLinks } = await sweepPageLinks(target, urlMap, 'nav-sweep')
    for (const pLink of paginationLinks) {
      if (!paginationVisited.has(pLink)) {
        paginationVisited.add(pLink)
        paginationToVisit.push(pLink)
      }
    }
  }

  while (paginationToVisit.length > 0) {
    const pagedUrl = paginationToVisit.shift()!
    const { paginationLinks } = await sweepPageLinks(pagedUrl, urlMap, 'pagination')
    for (const pLink of paginationLinks) {
      if (!paginationVisited.has(pLink)) {
        paginationVisited.add(pLink)
        paginationToVisit.push(pLink)
      }
    }
  }

  const result = Array.from(urlMap.values())
  fs.writeFileSync(path.join(OUTPUT_DIR, 'discovered-urls.json'), JSON.stringify(result, null, 2), 'utf-8')
  console.log(
    `[discover] Discovered ${result.length} total URLs (EN: ${result.filter((u) => u.locale === 'en').length}, ES: ${result.filter((u) => u.locale === 'es').length}).`
  )
  return result
}

// Allow standalone CLI execution: `tsx src/discover.ts [--sample]`
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('discover.ts')) {
  const isSample = process.argv.includes('--sample')
  discoverUrls({ mode: isSample ? 'sample' : 'full' }).catch((err) => {
    console.error('[discover] Fatal error:', err)
    process.exit(1)
  })
}
