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
import { sanityFetch } from './sanity';

/**
 * Global build-time Promise cache stored on `globalThis` so all ~660+ Astro SSG routes
 * and shared layout components (Header, Footer) reuse the exact in-flight Sanity queries
 * once per `astro build`. In `astro dev`, queries stay live so CMS edits appear immediately.
 */
const GLOBAL_CACHE_KEY = '__iwwtSanityBuildCache';

function getBuildCache(): Map<string, Promise<unknown>> | null {
  if (import.meta.env.DEV) {
    return null;
  }

  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_CACHE_KEY] instanceof Map)) {
    g[GLOBAL_CACHE_KEY] = new Map<string, Promise<unknown>>();
  }
  return g[GLOBAL_CACHE_KEY] as Map<string, Promise<unknown>>;
}

function cachedBuildQuery<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const cache = getBuildCache();
  if (!cache) {
    return fetcher();
  }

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
 * Fetches all `translation.metadata` documents once per build and indexes them in O(1) by document `_id`,
 * eliminating hundreds of correlated GROQ subqueries during static generation.
 */
export async function getAllTranslationMaps(): Promise<Map<string, TranslationRef[]>> {
  return cachedBuildQuery('translation-map', async () => {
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

async function fetchInBatches<T>(
  query: string,
  lang: Locale,
  batchSize = 100
): Promise<T[]> {
  const all: T[] = [];
  let start = 0;

  while (true) {
    const end = start + batchSize;
    const chunk = await sanityFetch<T[]>(query, { lang, start, end });
    if (!Array.isArray(chunk) || chunk.length === 0) {
      break;
    }
    all.push(...chunk);
    if (chunk.length < batchSize) {
      break;
    }
    start = end;
  }

  return all;
}

export async function getSiteSettings(lang: Locale): Promise<SiteSettings | null> {
  return cachedBuildQuery(`siteSettings:${lang}`, () =>
    sanityFetch<SiteSettings | null>(SITE_SETTINGS_QUERY, { lang })
  );
}

export async function getTourPackages(lang: Locale): Promise<TourPackage[]> {
  return cachedBuildQuery(`tourPackages:${lang}`, async () => {
    const [rawTours, translationMap] = await Promise.all([
      fetchInBatches<TourPackage>(TOUR_PACKAGES_SLICE_QUERY, lang, 100),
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

export async function getTourCategories(lang: Locale): Promise<TourCategory[]> {
  return cachedBuildQuery(`tourCategories:${lang}`, async () => {
    const [rawCategories, tours, translationMap] = await Promise.all([
      sanityFetch<TourCategory[]>(ALL_TOUR_CATEGORIES_QUERY, { lang }),
      getTourPackages(lang),
      getAllTranslationMaps(),
    ]);

    const countByCategoryId = new Map<string, number>();
    for (const tour of tours) {
      for (const cat of tour.categories || []) {
        if (cat?._id) {
          countByCategoryId.set(cat._id, (countByCategoryId.get(cat._id) ?? 0) + 1);
        }
      }
    }

    return rawCategories.map((cat) => ({
      ...cat,
      tourCount: countByCategoryId.get(cat._id) ?? 0,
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
  return cachedBuildQuery(`guidePosts:${lang}`, async () => {
    const [rawGuides, translationMap] = await Promise.all([
      fetchInBatches<GuidePost>(GUIDE_POSTS_SLICE_QUERY, lang, 120),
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
  return cachedBuildQuery(`fleetVehicles:${lang}`, () =>
    sanityFetch<FleetVehicle[]>(FLEET_VEHICLES_QUERY, { lang })
  );
}

export async function getTestimonials(lang: Locale): Promise<Testimonial[]> {
  return cachedBuildQuery(`testimonials:${lang}`, () =>
    sanityFetch<Testimonial[]>(TESTIMONIALS_QUERY, { lang })
  );
}

export async function getFaqItems(lang: Locale): Promise<FaqItem[]> {
  return cachedBuildQuery(`faqItems:${lang}`, () =>
    sanityFetch<FaqItem[]>(FAQ_ITEMS_QUERY, { lang })
  );
}

export async function getMediaGallery(lang: Locale): Promise<MediaGalleryItem[]> {
  return cachedBuildQuery(`mediaGallery:${lang}`, () =>
    sanityFetch<MediaGalleryItem[]>(MEDIA_GALLERY_QUERY, { lang })
  );
}

export async function getStaticPages(lang: Locale): Promise<StaticPage[]> {
  return cachedBuildQuery(`staticPages:${lang}`, async () => {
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
  return cachedBuildQuery('dashboardCounts', () =>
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
  const g = globalThis as Record<string, unknown>;
  const devCacheKey = '__iwwtDevRoutesCache';
  const existingDev = g[devCacheKey] as { paths: Set<string>; expiresAt: number } | undefined;

  if (import.meta.env.DEV && existingDev && existingDev.expiresAt > Date.now()) {
    return existingDev.paths;
  }

  return cachedBuildQuery('knownInternalPaths', async () => {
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

    if (import.meta.env.DEV) {
      g[devCacheKey] = { paths: valid, expiresAt: Date.now() + 60_000 };
    }

    return valid;
  });
}
