import type {
  FaqItem,
  FleetVehicle,
  GuidePost,
  Locale,
  MediaGalleryItem,
  SanityDashboardCounts,
  SiteSettings,
  StaticPage,
  Testimonial,
  TourCategory,
  TourPackage,
  TranslationRef,
} from '@/types/sanity';
import {
  getDocumentPath,
  isReservedEnRootSlug,
  isReservedEsSlug,
  STATIC_HUB_ROUTES,
  STATIC_PAGE_DEDICATED_HUB_SLUGS,
} from './i18n';
import {
  getDevCacheTtlMs,
  isDevCacheBypassed,
  sanityFetch,
} from './sanity';

/**
 * Shared Promise cache stored on `globalThis`:
 * - Production (`astro build`): permanent for the entire static build so ~682 routes reuse in-flight queries.
 * - Development (`astro dev`): cached + deduplicated with configurable TTL (default 5 min) so HMR reloads
 *   do not re-fetch Sanity on every route, with optional `SANITY_DEV_NOCACHE=1` bypass.
 */
const GLOBAL_BUILD_CACHE_KEY = '__iwwtSanityBuildCache';
const GLOBAL_DEV_QUERY_CACHE_KEY = '__iwwtSanityDevQueryCache';

interface DevQueryCacheEntry {
  promise: Promise<unknown>;
  expiresAt: number;
}

function getBuildCache(): Map<string, Promise<unknown>> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_BUILD_CACHE_KEY] instanceof Map)) {
    g[GLOBAL_BUILD_CACHE_KEY] = new Map<string, Promise<unknown>>();
  }
  return g[GLOBAL_BUILD_CACHE_KEY] as Map<string, Promise<unknown>>;
}

function getDevQueryCache(): Map<string, DevQueryCacheEntry> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_DEV_QUERY_CACHE_KEY] instanceof Map)) {
    g[GLOBAL_DEV_QUERY_CACHE_KEY] = new Map<string, DevQueryCacheEntry>();
  }
  return g[GLOBAL_DEV_QUERY_CACHE_KEY] as Map<string, DevQueryCacheEntry>;
}

function cachedQuery<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  if (import.meta.env.DEV) {
    if (isDevCacheBypassed()) {
      return fetcher();
    }

    const cache = getDevQueryCache();
    const now = Date.now();
    const existing = cache.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.promise as Promise<T>;
    }

    const promise = fetcher().catch((err) => {
      cache.delete(key);
      throw err;
    });

    cache.set(key, {
      promise,
      expiresAt: now + getDevCacheTtlMs(),
    });
    return promise;
  }

  const cache = getBuildCache();
  const existing = cache.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fetcher().catch((err) => {
    cache.delete(key);
    throw err;
  });

  cache.set(key, promise);
  return promise;
}

const IMAGE_PROJECTION = /* groq */ `{
  crop,
  hotspot,
  alt,
  caption,
  asset->{
    _id,
    url,
    metadata {
      lqip,
      dimensions {
        width,
        height,
        aspectRatio
      }
    }
  }
}`;

const SEO_PROJECTION = /* groq */ `{
  metaTitle,
  metaDescription,
  canonical,
  schemaOrgType,
  noIndex,
  ogImage ${IMAGE_PROJECTION}
}`;

export const ALL_TRANSLATION_METADATA_QUERY = /* groq */ `
  *[_type == "translation.metadata"]{
    "translations": translations[]{
      language,
      "docId": value->_id,
      "slug": value->slug.current,
      "title": value->title,
      "_type": value->_type
    }
  }
`;

export const SITE_SETTINGS_QUERY = /* groq */ `
  *[_type == "siteSettings" && language == $lang][0]{
    _id,
    _type,
    language,
    brandName,
    tagline,
    founderName,
    founderTitle,
    founderBio,
    founderPhoto ${IMAGE_PROJECTION},
    phone,
    whatsappNumber,
    whatsappDefaultMessage,
    email,
    offices,
    reviewLinks,
    heroHeadline,
    heroSubheadline,
    heroMainImage ${IMAGE_PROJECTION},
    heroInsetImage ${IMAGE_PROJECTION},
    aboutSectionImage ${IMAGE_PROJECTION},
    trustStats,
    homeSeoContent,
    primaryNav,
    footerLinks,
    customizedTourOptions,
    redirects,
    seo ${SEO_PROJECTION},
    legacyUrl,
    needsContentReview,
    needsPhoto,
    migrationNotes
  }
`;

export const NAV_TOUR_CATEGORIES_QUERY = /* groq */ `
  *[_type == "tourCategory" && language == $lang && defined(slug.current)]
  | order(coalesce(sortOrder, 999) asc, title asc){
    _id,
    _type,
    language,
    title,
    "slug": slug.current
  }
`;

export const TOUR_CATEGORY_CARDS_QUERY = /* groq */ `
  *[_type == "tourCategory" && language == $lang && defined(slug.current)]
  | order(coalesce(sortOrder, 999) asc, title asc){
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    shortTagline,
    sortOrder,
    "tourCount": count(*[_type == "tourPackage" && language == $lang && defined(slug.current) && references(^._id)]),
    heroImage ${IMAGE_PROJECTION},
    cardImage ${IMAGE_PROJECTION}
  }
`;

export const ALL_TOUR_CATEGORIES_QUERY = /* groq */ `
  *[_type == "tourCategory" && language == $lang && defined(slug.current)]
  | order(coalesce(sortOrder, 999) asc, title asc){
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    shortTagline,
    sortOrder,
    "tourCount": count(*[_type == "tourPackage" && language == $lang && defined(slug.current) && references(^._id)]),
    introBody,
    seoContent,
    faqs[]->{
      _id,
      _type,
      language,
      question,
      answer,
      category,
      sortOrder
    },
    inlineFaqs,
    heroImage ${IMAGE_PROJECTION},
    cardImage ${IMAGE_PROJECTION},
    seo ${SEO_PROJECTION},
    legacyUrl,
    needsPhoto,
    needsContentReview,
    migrationNotes
  }
`;

export const FEATURED_TOUR_CARDS_QUERY = /* groq */ `
  *[_type == "tourPackage" && language == $lang && defined(slug.current)]
  | order(coalesce(featuredOnHome, false) desc, defined(cardImage.asset) desc, coalesce(durationDays, 999) asc, title asc)[0...$end]{
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    durationLabel,
    durationNights,
    durationDays,
    routeStops,
    themes,
    featuredOnHome,
    summary,
    heroImage ${IMAGE_PROJECTION},
    cardImage ${IMAGE_PROJECTION}
  }
`;

const TOUR_PACKAGES_COUNT_QUERY = /* groq */ `
  count(*[_type == "tourPackage" && language == $lang && defined(slug.current)])
`;

const TOUR_PACKAGES_SLICE_QUERY = /* groq */ `
  *[_type == "tourPackage" && language == $lang && defined(slug.current)]
  | order(_id asc)[$start...$end]{
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    "categories": categories[]->{
      _id,
      title,
      "slug": slug.current
    },
    durationLabel,
    durationNights,
    durationDays,
    priceDisplay,
    routeStops,
    countries,
    themes,
    featuredOnHome,
    summary,
    overviewBody,
    highlights,
    itineraryDays,
    inclusions,
    exclusions,
    suggestedVehicles[]->{
      _id,
      _type,
      language,
      name,
      "slug": slug.current,
      categoryTag,
      seatingCapacity,
      recommendedPax,
      luggageCapacity,
      priceRangeNote,
      features,
      image ${IMAGE_PROJECTION}
    },
    faqs[]->{
      _id,
      _type,
      language,
      question,
      answer,
      category,
      sortOrder
    },
    inlineFaqs,
    heroImage ${IMAGE_PROJECTION},
    cardImage ${IMAGE_PROJECTION},
    gallery[] ${IMAGE_PROJECTION},
    seo ${SEO_PROJECTION},
    legacyUrl,
    needsContentReview,
    needsPhoto,
    migrationNotes
  }
`;

const GUIDE_POSTS_COUNT_QUERY = /* groq */ `
  count(*[_type == "guidePost" && language == $lang && defined(slug.current)])
`;

const GUIDE_POSTS_SLICE_QUERY = /* groq */ `
  *[_type == "guidePost" && language == $lang && defined(slug.current)]
  | order(_id asc)[$start...$end]{
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    guideType,
    publishedAt,
    authorName,
    excerpt,
    body,
    relatedTours[]->{
      _id,
      title,
      "slug": slug.current,
      durationLabel,
      cardImage ${IMAGE_PROJECTION}
    },
    faqs[]->{
      _id,
      _type,
      language,
      question,
      answer,
      category,
      sortOrder
    },
    inlineFaqs,
    heroImage ${IMAGE_PROJECTION},
    seo ${SEO_PROJECTION},
    legacyUrl,
    needsContentReview,
    needsPhoto,
    migrationNotes
  }
`;

export const FLEET_VEHICLES_QUERY = /* groq */ `
  *[_type == "fleetVehicle" && language == $lang]
  | order(coalesce(sortOrder, 999) asc, name asc){
    _id,
    _type,
    language,
    name,
    "slug": slug.current,
    categoryTag,
    seatingCapacity,
    recommendedPax,
    luggageCapacity,
    priceRangeNote,
    features,
    sortOrder,
    image ${IMAGE_PROJECTION},
    legacyUrl,
    needsPhoto
  }
`;

export const TESTIMONIALS_QUERY = /* groq */ `
  *[_type == "testimonial" && language == $lang]
  | order(featured desc, _createdAt desc){
    _id,
    _type,
    language,
    guestName,
    guestOrigin,
    headline,
    quote,
    rating,
    source,
    sourceUrl,
    visitDate,
    featured,
    tourTaken->{
      _id,
      title,
      "slug": slug.current
    }
  }
`;

export const FAQ_ITEMS_QUERY = /* groq */ `
  *[_type == "faqItem" && language == $lang]
  | order(coalesce(sortOrder, 999) asc, question asc){
    _id,
    _type,
    language,
    question,
    answer,
    category,
    sortOrder
  }
`;

export const MEDIA_GALLERY_QUERY = /* groq */ `
  *[_type == "mediaGallery" && language == $lang]
  | order(coalesce(sortOrder, 999) asc, title asc){
    _id,
    _type,
    language,
    mediaType,
    title,
    caption,
    locationTag,
    image ${IMAGE_PROJECTION},
    youtubeId,
    youtubeUrl,
    sortOrder
  }
`;

export const STATIC_PAGES_QUERY = /* groq */ `
  *[_type == "staticPage" && language == $lang && defined(slug.current)]
  | order(title asc){
    _id,
    _type,
    language,
    title,
    "slug": slug.current,
    templateVariant,
    body,
    heroImage ${IMAGE_PROJECTION},
    seo ${SEO_PROJECTION},
    legacyUrl,
    needsContentReview,
    needsPhoto,
    migrationNotes
  }
`;

export const DASHBOARD_COUNTS_QUERY = /* groq */ `{
  "siteSettings": {
    "en": count(*[_type == "siteSettings" && language == "en"]),
    "es": count(*[_type == "siteSettings" && language == "es"])
  },
  "tourCategory": {
    "en": count(*[_type == "tourCategory" && language == "en"]),
    "es": count(*[_type == "tourCategory" && language == "es"])
  },
  "tourPackage": {
    "en": count(*[_type == "tourPackage" && language == "en"]),
    "es": count(*[_type == "tourPackage" && language == "es"])
  },
  "guidePost": {
    "en": count(*[_type == "guidePost" && language == "en"]),
    "es": count(*[_type == "guidePost" && language == "es"])
  },
  "fleetVehicle": {
    "en": count(*[_type == "fleetVehicle" && language == "en"]),
    "es": count(*[_type == "fleetVehicle" && language == "es"])
  },
  "testimonial": {
    "en": count(*[_type == "testimonial" && language == "en"]),
    "es": count(*[_type == "testimonial" && language == "es"])
  },
  "faqItem": {
    "en": count(*[_type == "faqItem" && language == "en"]),
    "es": count(*[_type == "faqItem" && language == "es"])
  },
  "mediaGallery": {
    "en": count(*[_type == "mediaGallery" && language == "en"]),
    "es": count(*[_type == "mediaGallery" && language == "es"])
  },
  "staticPage": {
    "en": count(*[_type == "staticPage" && language == "en"]),
    "es": count(*[_type == "staticPage" && language == "es"])
  },
  "needsPhotoCount": count(*[needsPhoto == true]),
  "needsReviewCount": count(*[needsContentReview == true])
}`;

interface RawTranslationEntry {
  language: Locale;
  docId?: string | null;
  slug?: string | null;
  title?: string | null;
  _type?: string | null;
}

interface RawTranslationMetadataDoc {
  translations?: RawTranslationEntry[] | null;
}

/**
 * Fetches all `translation.metadata` documents once per cache window and indexes them in O(1) by document `_id`,
 * eliminating hundreds of correlated GROQ subqueries.
 */
export async function getAllTranslationMaps(): Promise<Map<string, TranslationRef[]>> {
  return cachedQuery('translation-map', async () => {
    const docs = await sanityFetch<RawTranslationMetadataDoc[]>(ALL_TRANSLATION_METADATA_QUERY);
    const byDocId = new Map<string, TranslationRef[]>();

    for (const doc of docs || []) {
      const entries = (doc.translations || []).filter(
        (item): item is RawTranslationEntry => Boolean(item && item.language && item.docId)
      );
      if (entries.length === 0) continue;

      const refs: TranslationRef[] = entries.map((item) => ({
        language: item.language,
        slug: item.slug ?? null,
        title: item.title ?? null,
        _type: item._type ?? undefined,
      }));

      for (const item of entries) {
        if (item.docId) {
          byDocId.set(item.docId, refs);
        }
      }
    }

    return byDocId;
  });
}

async function fetchInParallelBatches<T>(
  countQuery: string,
  sliceQuery: string,
  lang: Locale,
  batchSize = 100
): Promise<T[]> {
  const [total, firstChunk] = await Promise.all([
    sanityFetch<number>(countQuery, { lang }),
    sanityFetch<T[]>(sliceQuery, { lang, start: 0, end: batchSize }),
  ]);

  const initial = Array.isArray(firstChunk) ? firstChunk : [];
  if (typeof total !== 'number' || total <= batchSize || initial.length < batchSize) {
    return initial;
  }

  const remainingRequests: Promise<T[]>[] = [];
  for (let start = batchSize; start < total; start += batchSize) {
    const end = start + batchSize;
    remainingRequests.push(sanityFetch<T[]>(sliceQuery, { lang, start, end }));
  }

  const remainingChunks = await Promise.all(remainingRequests);
  return [initial, ...remainingChunks].flatMap((chunk) => (Array.isArray(chunk) ? chunk : []));
}

export async function getSiteSettings(lang: Locale): Promise<SiteSettings | null> {
  return cachedQuery(`siteSettings:${lang}`, () =>
    sanityFetch<SiteSettings | null>(SITE_SETTINGS_QUERY, { lang })
  );
}

export async function getTourPackages(lang: Locale): Promise<TourPackage[]> {
  return cachedQuery(`tourPackages:${lang}`, async () => {
    const [rawTours, translationMap] = await Promise.all([
      fetchInParallelBatches<TourPackage>(
        TOUR_PACKAGES_COUNT_QUERY,
        TOUR_PACKAGES_SLICE_QUERY,
        lang,
        100
      ),
      getAllTranslationMaps(),
    ]);

    const hydrated = rawTours.map((tour) => ({
      ...tour,
      translations: translationMap.get(tour._id) ?? null,
    }));

    return hydrated.sort((a, b) => {
      const featDiff = Number(Boolean(b.featuredOnHome)) - Number(Boolean(a.featuredOnHome));
      if (featDiff !== 0) return featDiff;
      const durDiff = (a.durationDays ?? 999) - (b.durationDays ?? 999);
      if (durDiff !== 0) return durDiff;
      return (a.title || '').localeCompare(b.title || '');
    });
  });
}

/**
 * Ultra-light category list strictly for Header/Footer navigation (`title`, `slug`).
 */
export async function getNavTourCategories(
  lang: Locale
): Promise<Array<Pick<TourCategory, '_id' | 'title' | 'slug'>>> {
  return cachedQuery(`navTourCategories:${lang}`, () =>
    sanityFetch<Array<Pick<TourCategory, '_id' | 'title' | 'slug'>>>(
      NAV_TOUR_CATEGORIES_QUERY,
      { lang }
    )
  );
}

/**
 * Lightweight category cards (with server-computed `tourCount` & thumbnails) for Home & Hubs.
 */
export async function getTourCategoryCards(lang: Locale): Promise<TourCategory[]> {
  return cachedQuery(`tourCategoryCards:${lang}`, () =>
    sanityFetch<TourCategory[]>(TOUR_CATEGORY_CARDS_QUERY, { lang })
  );
}

export async function getTourCategories(lang: Locale): Promise<TourCategory[]> {
  return cachedQuery(`tourCategories:${lang}`, async () => {
    const [rawCategories, translationMap] = await Promise.all([
      sanityFetch<TourCategory[]>(ALL_TOUR_CATEGORIES_QUERY, { lang }),
      getAllTranslationMaps(),
    ]);

    return (rawCategories || []).map((cat) => ({
      ...cat,
      tourCount: typeof cat.tourCount === 'number' ? cat.tourCount : 0,
      translations: translationMap.get(cat._id) ?? null,
    }));
  });
}

export async function getTourCategoryBySlug(
  lang: Locale,
  slug: string
): Promise<TourCategory | null> {
  const categories = await getTourCategories(lang);
  return categories.find((cat) => cat.slug === slug) ?? null;
}

export async function getFeaturedTours(lang: Locale, limit = 6): Promise<TourPackage[]> {
  if (import.meta.env.DEV) {
    const fetchEnd = Math.max(limit * 3, 18);
    return cachedQuery(`featuredTourCards:${lang}:${limit}`, async () => {
      const tours = await sanityFetch<TourPackage[]>(FEATURED_TOUR_CARDS_QUERY, {
        lang,
        end: fetchEnd,
      });
      const list = Array.isArray(tours) ? tours : [];
      const preferred = list.filter((tour) => tour.featuredOnHome || tour.cardImage?.asset);
      const pool = preferred.length >= limit ? preferred : list;
      return pool.slice(0, limit);
    });
  }

  const tours = await getTourPackages(lang);
  const preferred = tours.filter((tour) => tour.featuredOnHome || tour.cardImage?.asset);
  const pool = preferred.length >= limit ? preferred : tours;
  return pool.slice(0, limit);
}

export async function getToursByCategoryId(
  lang: Locale,
  categoryId: string
): Promise<TourPackage[]> {
  const tours = await getTourPackages(lang);
  return tours
    .filter((tour) => (tour.categories || []).some((cat) => cat._id === categoryId))
    .sort((a, b) => {
      const durDiff = (a.durationDays ?? 999) - (b.durationDays ?? 999);
      if (durDiff !== 0) return durDiff;
      return (a.title || '').localeCompare(b.title || '');
    });
}

export async function getTourPackageBySlug(
  lang: Locale,
  slug: string
): Promise<TourPackage | null> {
  const tours = await getTourPackages(lang);
  return tours.find((tour) => tour.slug === slug) ?? null;
}

export function getRelatedToursForTour(
  target: TourPackage,
  allTours: TourPackage[],
  limit = 3
): TourPackage[] {
  const categoryIds = new Set((target.categories || []).map((c) => c._id));
  const candidates = allTours.filter((t) => t._id !== target._id);

  const sameCategory = candidates.filter((t) =>
    (t.categories || []).some((c) => categoryIds.has(c._id))
  );
  const rest = candidates.filter(
    (t) => !(t.categories || []).some((c) => categoryIds.has(c._id))
  );

  return [...sameCategory, ...rest].slice(0, limit);
}

export async function getGuidePosts(lang: Locale): Promise<GuidePost[]> {
  return cachedQuery(`guidePosts:${lang}`, async () => {
    const [rawGuides, translationMap] = await Promise.all([
      fetchInParallelBatches<GuidePost>(
        GUIDE_POSTS_COUNT_QUERY,
        GUIDE_POSTS_SLICE_QUERY,
        lang,
        120
      ),
      getAllTranslationMaps(),
    ]);

    const hydrated = rawGuides.map((guide) => ({
      ...guide,
      translations: translationMap.get(guide._id) ?? null,
    }));

    return hydrated.sort((a, b) => {
      const dateA = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const dateB = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      if (dateB !== dateA) return dateB - dateA;
      return (a.title || '').localeCompare(b.title || '');
    });
  });
}

export async function getGuidePostBySlug(lang: Locale, slug: string): Promise<GuidePost | null> {
  const guides = await getGuidePosts(lang);
  return guides.find((guide) => guide.slug === slug) ?? null;
}

export async function getFleetVehicles(lang: Locale): Promise<FleetVehicle[]> {
  return cachedQuery(`fleetVehicles:${lang}`, () =>
    sanityFetch<FleetVehicle[]>(FLEET_VEHICLES_QUERY, { lang })
  );
}

export async function getTestimonials(lang: Locale): Promise<Testimonial[]> {
  return cachedQuery(`testimonials:${lang}`, () =>
    sanityFetch<Testimonial[]>(TESTIMONIALS_QUERY, { lang })
  );
}

export async function getFaqItems(lang: Locale): Promise<FaqItem[]> {
  return cachedQuery(`faqItems:${lang}`, () =>
    sanityFetch<FaqItem[]>(FAQ_ITEMS_QUERY, { lang })
  );
}

export async function getMediaGallery(lang: Locale): Promise<MediaGalleryItem[]> {
  return cachedQuery(`mediaGallery:${lang}`, () =>
    sanityFetch<MediaGalleryItem[]>(MEDIA_GALLERY_QUERY, { lang })
  );
}

export async function getStaticPages(lang: Locale): Promise<StaticPage[]> {
  return cachedQuery(`staticPages:${lang}`, async () => {
    const [pages, translationMap] = await Promise.all([
      sanityFetch<StaticPage[]>(STATIC_PAGES_QUERY, { lang }),
      getAllTranslationMaps(),
    ]);
    return pages.map((page) => ({
      ...page,
      translations: translationMap.get(page._id) ?? null,
    }));
  });
}

export async function getStaticPageBySlug(lang: Locale, slug: string): Promise<StaticPage | null> {
  const pages = await getStaticPages(lang);
  return pages.find((page) => page.slug === slug) ?? null;
}

export async function getDashboardCounts(): Promise<SanityDashboardCounts> {
  return cachedQuery('dashboardCounts', () =>
    sanityFetch<SanityDashboardCounts>(DASHBOARD_COUNTS_QUERY)
  );
}

const ALL_ROUTE_SLUGS_QUERY = /* groq */ `
  *[_type in ["tourCategory", "tourPackage", "guidePost", "staticPage"] && defined(slug.current)]{
    _type,
    language,
    "slug": slug.current
  }
`;

export async function getKnownInternalPaths(): Promise<Set<string>> {
  return cachedQuery('knownInternalPaths', async () => {
    const docs = await sanityFetch<Array<{ _type: string; language?: Locale; slug: string }>>(
      ALL_ROUTE_SLUGS_QUERY
    );

    const valid = new Set<string>(['/', '/es', '/robots.txt', '/sitemap-index.xml']);

    for (const pair of Object.values(STATIC_HUB_ROUTES)) {
      valid.add(pair.en);
      valid.add(pair.es);
    }

    for (const doc of docs || []) {
      const slug = typeof doc?.slug === 'string' ? doc.slug.trim() : '';
      const lang: Locale = doc?.language === 'es' ? 'es' : 'en';
      if (!slug) continue;

      if (doc._type === 'staticPage' && STATIC_PAGE_DEDICATED_HUB_SLUGS.has(slug.toLowerCase())) {
        continue;
      }
      if (doc._type === 'guidePost') {
        if (lang === 'en' && isReservedEnRootSlug(slug)) continue;
        if (lang === 'es' && isReservedEsSlug(slug)) continue;
      }

      valid.add(getDocumentPath(doc._type, slug, lang));
    }

    return valid;
  });
}
