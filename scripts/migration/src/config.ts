import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { DiscoveredUrl } from './types.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export const MIGRATION_ROOT = path.resolve(__dirname, '..')
export const REPO_ROOT = path.resolve(MIGRATION_ROOT, '../..')
export const CACHE_DIR = path.join(MIGRATION_ROOT, '.cache')
export const HTML_CACHE_DIR = path.join(CACHE_DIR, 'html')
export const OUTPUT_DIR = path.join(MIGRATION_ROOT, 'output')

export const BASE_URL = 'https://www.indiaworldwidetravel.com'
export const REQUEST_CONCURRENCY = 4
export const IMAGE_VALIDATION_CONCURRENCY = 5
export const SCRAPE_BATCH_SIZE = 20
export const POLITE_DELAY_MS = 250
export const MAX_RETRIES = 3

export const CONTACT_DEFAULTS = {
  phone: '+91-9413901196',
  whatsappNumber: '+91-9413901196',
  email: 'info@indiaworldwidetravel.com',
  jaipurAddress: '56/67 Rajat Path, Mansarovar, Jaipur, Rajasthan, India 302020',
  delhiAddress: 'J39/1, 3rd Floor, Street No. 7, Garhi, Amrit Puri-B, East of Kailash, New Delhi-110065',
  keralaAddress: 'Muttathiparambu PO Cherthala, Alappuzha, Kerala - 688527',
} as const

/**
 * Reserved top-level route segments in Astro that root /[slug].astro MUST NEVER collide with.
 */
export const RESERVED_ROOT_SLUGS = new Set([
  'blog',
  'faq',
  'contact-us',
  'customized-tour',
  'testimonial',
  'car-and-driver-services',
  'photo-gallery',
  'videos',
  'india-tour-packages',
  'packages',
  'package',
  'page',
  'es',
  'api',
  '404',
  'robots.txt',
  'sitemap.xml',
  'sitemap-index.xml',
])

export const RESERVED_ES_SLUGS = new Set([
  'blog',
  'contacto',
  'opiniones',
  'preguntas-frecuentes',
  'galeria-de-fotos',
  'videos',
  'paquetes-turisticos-india',
  'alquiler-de-coche-con-chofer-india',
  'tour-personalizado-india',
  'circuitos',
  'circuito',
  'pagina',
  '404',
])

export function resolveSitemapPath(): string | null {
  const candidates = [
    process.env.SITEMAP_JSON_PATH,
    path.join(REPO_ROOT, 'indiaworldwidetravel.com-sitemap-urls.json'),
    path.join(MIGRATION_ROOT, 'data', 'indiaworldwidetravel.com-sitemap-urls.json'),
    'C:\\Users\\karan\\Desktop\\IndiaWorldWideTravel\\indiaworldwidetravel.com-sitemap-urls.json',
  ].filter((p): p is string => Boolean(p && p.trim()))

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

/**
 * Explicit un-sitemapped EN + ES routes required in discovery regardless of sitemap gaps.
 */
export const SEED_URLS: Array<Pick<DiscoveredUrl, 'path' | 'locale' | 'template'>> = [
  { path: '/', locale: 'en', template: 'home' },
  { path: '/es', locale: 'es', template: 'home' },
  { path: '/india-tour-packages', locale: 'en', template: 'categoryHub' },
  { path: '/es/paquetes-turisticos-india', locale: 'es', template: 'categoryHub' },
  { path: '/customized-tour', locale: 'en', template: 'customizedTour' },
  { path: '/es/tour-personalizado-india', locale: 'es', template: 'customizedTour' },
  { path: '/car-and-driver-services', locale: 'en', template: 'carAndDriver' },
  { path: '/es/alquiler-de-coche-con-chofer-india', locale: 'es', template: 'carAndDriver' },
  { path: '/testimonial', locale: 'en', template: 'testimonial' },
  { path: '/es/opiniones', locale: 'es', template: 'testimonial' },
  { path: '/faq', locale: 'en', template: 'faq' },
  { path: '/es/preguntas-frecuentes', locale: 'es', template: 'faq' },
  { path: '/blog', locale: 'en', template: 'blogHub' },
  { path: '/es/blog', locale: 'es', template: 'blogHub' },
  { path: '/photo-gallery', locale: 'en', template: 'photoGallery' },
  { path: '/es/galeria-de-fotos', locale: 'es', template: 'photoGallery' },
  { path: '/videos', locale: 'en', template: 'videos' },
  { path: '/es/videos', locale: 'es', template: 'videos' },
  { path: '/contact-us', locale: 'en', template: 'contact' },
  { path: '/es/contacto', locale: 'es', template: 'contact' },
  { path: '/page/about-us', locale: 'en', template: 'staticPage' },
  { path: '/page/confidence-safety', locale: 'en', template: 'staticPage' },
  { path: '/page/visa-information', locale: 'en', template: 'staticPage' },
  { path: '/page/india-travel-insurance', locale: 'en', template: 'staticPage' },
  { path: '/page/terms-conditions', locale: 'en', template: 'staticPage' },
  { path: '/page/refund', locale: 'en', template: 'staticPage' },
  { path: '/page/privacy-policy', locale: 'en', template: 'staticPage' },
  { path: '/page/disclaimer', locale: 'en', template: 'staticPage' },
]

/**
 * Representative sample subset (1-2 EN + ES URLs per template + /customized-tour + incomplete Kerala tour)
 * for `npm run migrate:sample`.
 */
export const SAMPLE_PATHS: string[] = [
  '/',
  '/es',
  '/india-tour-packages',
  '/es/paquetes-turisticos-india',
  '/packages/golden-triangle-tours',
  '/es/circuitos/tours-triangulo-dorado',
  '/package/golden-triangle-tour-with-udaipur',
  '/es/circuito/triangulo-dorado-con-udaipur',
  '/package/premium-kerala-tour-package',
  '/es/circuito/tour-kerala-premium',
  '/force-urbania-rental-cost-in-india',
  '/varanasi',
  '/es/cuantos-dias-necesitas-para-viajar-por-la-india-guia-sobre-la-duracion-ideal-del-itinerario',
  '/car-and-driver-services',
  '/es/alquiler-de-coche-con-chofer-india',
  '/testimonial',
  '/es/opiniones',
  '/faq',
  '/es/preguntas-frecuentes',
  '/blog',
  '/es/blog',
  '/photo-gallery',
  '/es/galeria-de-fotos',
  '/videos',
  '/es/videos',
  '/contact-us',
  '/es/contacto',
  '/customized-tour',
  '/es/tour-personalizado-india',
  '/page/about-us',
  '/es/pagina/sobre-nosotros',
  '/page/terms-conditions',
  '/page/india-travel-insurance',
]

/**
 * Known static route translation pairs used when hreflang is missing or when linking EN <-> ES hubs.
 */
export const STATIC_ROUTE_PAIRS: Array<{ key: string; en: string; es: string }> = [
  { key: 'home', en: '/', es: '/es' },
  { key: 'category-hub', en: '/india-tour-packages', es: '/es/paquetes-turisticos-india' },
  { key: 'customized-tour', en: '/customized-tour', es: '/es/tour-personalizado-india' },
  { key: 'car-driver', en: '/car-and-driver-services', es: '/es/alquiler-de-coche-con-chofer-india' },
  { key: 'testimonial', en: '/testimonial', es: '/es/opiniones' },
  { key: 'faq', en: '/faq', es: '/es/preguntas-frecuentes' },
  { key: 'blog', en: '/blog', es: '/es/blog' },
  { key: 'photo-gallery', en: '/photo-gallery', es: '/es/galeria-de-fotos' },
  { key: 'videos', en: '/videos', es: '/es/videos' },
  { key: 'contact', en: '/contact-us', es: '/es/contacto' },
]

/**
 * Legacy typo / cleanup 301 redirect defaults for Cloudflare Pages output/_redirects.
 */
export const LEGACY_REDIRECT_DEFAULTS: Array<{ source: string; destination: string; permanent: boolean; note: string }> = [
  {
    source: '/package/south-lndia-luxury-private-tour',
    destination: '/package/south-india-luxury-private-tour',
    permanent: true,
    note: 'Optional typo canonicalization (keep or preserve if preserving exact legacy URL)',
  },
  {
    source: '/package/snow-leopard-safari-your-in-ladakh',
    destination: '/package/snow-leopard-safari-tour-in-ladakh',
    permanent: true,
    note: 'Optional typo canonicalization',
  },
  {
    source: '/yoga-and-meditation-destinations-ini-ndia',
    destination: '/yoga-and-meditation-destinations-in-india',
    permanent: true,
    note: 'Optional typo canonicalization',
  },
  {
    source: '/index.php/*',
    destination: '/:splat',
    permanent: true,
    note: 'Legacy Laravel front-controller strip',
  },
]
