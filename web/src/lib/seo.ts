import { buildImageUrl } from './image';
import { getAlternateLocaleUrl, normalizeRoutePath } from './i18n';
import type {
  FaqItem,
  GuidePost,
  InlineFaq,
  Locale,
  PortableTextContent,
  SanityImageField,
  SeoFields,
  SiteSettings,
  TourPackage,
  TranslationRef,
} from '@/types/sanity';

export const SITE_URL = 'https://www.indiaworldwidetravel.com';

export interface HreflangLink {
  hreflang: 'en' | 'es' | 'x-default';
  href: string;
}

export interface PageSeoMeta {
  title: string;
  description: string;
  canonical: string;
  ogImageUrl?: string | null;
  ogLocale: 'en_US' | 'es_ES';
  noIndex: boolean;
  hreflangs: HreflangLink[];
  alternateUrl: string;
  hasExactTranslation: boolean;
}

export function buildCanonicalUrl(pathname: string, explicitCanonical?: string | null): string {
  if (explicitCanonical && explicitCanonical.trim().length > 0) {
    const trimmed = explicitCanonical.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const cleanPath = normalizeRoutePath(url.pathname);
      return `${url.origin}${cleanPath === '/' ? '/' : cleanPath}`;
    }
    const cleanExplicit = normalizeRoutePath(trimmed);
    return `${SITE_URL}${cleanExplicit === '/' ? '/' : cleanExplicit}`;
  }

  const normalized = normalizeRoutePath(pathname);
  return `${SITE_URL}${normalized === '/' ? '/' : normalized}`;
}

export function buildHreflangLinks(options: {
  currentPath: string;
  lang: Locale;
  translations?: TranslationRef[] | null;
}): {
  hreflangs: HreflangLink[];
  alternateUrl: string;
  hasExactTranslation: boolean;
} {
  const currentNorm = normalizeRoutePath(options.currentPath);
  const currentAbsolute = buildCanonicalUrl(currentNorm);
  const alternate = getAlternateLocaleUrl(currentNorm, options.lang, options.translations);

  if (options.lang === 'en') {
    if (!alternate.isTranslated) {
      // Option A: Omit `es` hreflang completely on untranslated EN-only pages
      return {
        hreflangs: [
          { hreflang: 'en', href: currentAbsolute },
          { hreflang: 'x-default', href: currentAbsolute },
        ],
        alternateUrl: alternate.url,
        hasExactTranslation: false,
      };
    }

    const esAbsolute = buildCanonicalUrl(alternate.url);
    return {
      hreflangs: [
        { hreflang: 'en', href: currentAbsolute },
        { hreflang: 'es', href: esAbsolute },
        { hreflang: 'x-default', href: currentAbsolute },
      ],
      alternateUrl: alternate.url,
      hasExactTranslation: true,
    };
  }

  // Current language is `es`
  if (!alternate.isTranslated) {
    const fallbackEnAbsolute = buildCanonicalUrl('/');
    return {
      hreflangs: [
        { hreflang: 'es', href: currentAbsolute },
        { hreflang: 'x-default', href: fallbackEnAbsolute },
      ],
      alternateUrl: alternate.url,
      hasExactTranslation: false,
    };
  }

  const enAbsolute = buildCanonicalUrl(alternate.url);
  return {
    hreflangs: [
      { hreflang: 'en', href: enAbsolute },
      { hreflang: 'es', href: currentAbsolute },
      { hreflang: 'x-default', href: enAbsolute },
    ],
    alternateUrl: alternate.url,
    hasExactTranslation: true,
  };
}

export function resolvePageSeo(options: {
  currentPath: string;
  lang: Locale;
  title?: string;
  description?: string;
  seo?: SeoFields | null;
  fallbackImage?: SanityImageField | null;
  translations?: TranslationRef[] | null;
  siteBrandName?: string;
}): PageSeoMeta {
  const brand = options.siteBrandName || 'India World Wide Travel';
  const rawTitle = options.seo?.metaTitle?.trim() || options.title?.trim() || brand;
  const fullTitle = rawTitle.toLowerCase().includes('india world wide travel')
    ? rawTitle
    : `${rawTitle} | ${brand}`;

  const defaultDesc =
    options.lang === 'es'
      ? 'Circuitos privados por India con chofer experto, vehículos confortables y atención personal desde Jaipur.'
      : 'Private car and driver tours across India hosted personally from Jaipur with 30+ years of experience.';

  const description = options.seo?.metaDescription?.trim() || options.description?.trim() || defaultDesc;
  const canonical = buildCanonicalUrl(options.currentPath, options.seo?.canonical);

  const imageSource = options.seo?.ogImage || options.fallbackImage;
  const ogImageUrl = buildImageUrl(imageSource, { width: 1200, height: 630, fit: 'crop' });

  const { hreflangs, alternateUrl, hasExactTranslation } = buildHreflangLinks({
    currentPath: options.currentPath,
    lang: options.lang,
    translations: options.translations,
  });

  return {
    title: fullTitle,
    description,
    canonical,
    ogImageUrl,
    ogLocale: options.lang === 'es' ? 'es_ES' : 'en_US',
    noIndex: Boolean(options.seo?.noIndex),
    hreflangs,
    alternateUrl,
    hasExactTranslation,
  };
}

function portableTextToPlainText(value: PortableTextContent | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (!Array.isArray(value)) return '';

  return value
    .map((block) => {
      if (!block || !Array.isArray(block.children)) return '';
      return block.children.map((child) => child?.text || '').join('');
    })
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLocalBusinessJsonLd(options: {
  siteSettings?: SiteSettings | null;
  lang: Locale;
  pageUrl?: string;
  ratingValue?: string;
  reviewCount?: string;
}): Record<string, unknown> {
  const s = options.siteSettings;
  const brandName = s?.brandName || 'India World Wide Travel';
  const sameAs = [
    s?.reviewLinks?.tripadvisorUrl,
    s?.reviewLinks?.googleUrl,
    s?.reviewLinks?.trustpilotUrl,
    s?.reviewLinks?.instagramUrl,
    s?.reviewLinks?.facebookUrl,
    s?.reviewLinks?.youtubeUrl,
  ].filter((u): u is string => typeof u === 'string' && u.trim().length > 0);

  const primaryOffice = s?.offices?.[0];
  const logoOrHero = buildImageUrl(s?.founderPhoto || s?.heroMainImage, { width: 800 });

  return {
    '@context': 'https://schema.org',
    '@type': 'TravelAgency',
    '@id': `${SITE_URL}/#organization`,
    name: brandName,
    url: options.pageUrl || SITE_URL,
    ...(logoOrHero ? { image: logoOrHero } : {}),
    telephone: s?.phone || s?.whatsappNumber || '+91-9413901196',
    email: s?.email || 'info@indiaworldwidetravel.com',
    inLanguage: options.lang === 'es' ? 'es' : 'en',
    founder: {
      '@type': 'Person',
      name: s?.founderName || 'Bhagwan Soni',
    },
    ...(primaryOffice
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: primaryOffice.address,
            addressLocality: primaryOffice.city,
            postalCode: primaryOffice.postalCode || undefined,
            addressCountry: 'IN',
          },
        }
      : {}),
    ...(s?.offices && s.offices.length > 0
      ? {
          areaServed: s.offices.map((o) => ({
            '@type': 'City',
            name: o.city,
          })),
        }
      : {}),
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: options.ratingValue || '4.9',
      reviewCount: options.reviewCount || '200',
      bestRating: '5',
      worstRating: '1',
    },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildTouristTripJsonLd(options: {
  tour: TourPackage;
  lang: Locale;
  pageUrl: string;
  brandName?: string;
}): Record<string, unknown> {
  const { tour, lang, pageUrl, brandName = 'India World Wide Travel' } = options;
  const imageUrl = buildImageUrl(tour.cardImage || tour.heroImage, { width: 1200 });

  const itineraryItems =
    tour.itineraryDays && tour.itineraryDays.length > 0
      ? tour.itineraryDays.map((day, idx) => ({
          '@type': 'ListItem',
          position: day.dayNumber || idx + 1,
          name: day.title,
          ...(day.description
            ? { description: portableTextToPlainText(day.description) }
            : {}),
        }))
      : (tour.routeStops || []).map((stop, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: stop,
        }));

  return {
    '@context': 'https://schema.org',
    '@type': 'TouristTrip',
    name: tour.title,
    description: tour.summary || tour.seo?.metaDescription || tour.title,
    url: pageUrl,
    inLanguage: lang,
    ...(imageUrl ? { image: imageUrl } : {}),
    touristType: lang === 'es' ? 'Familias y Parejas' : 'Families and Couples',
    provider: {
      '@type': 'TravelAgency',
      name: brandName,
      url: SITE_URL,
    },
    ...(itineraryItems.length > 0
      ? {
          itinerary: {
            '@type': 'ItemList',
            numberOfItems: itineraryItems.length,
            itemListElement: itineraryItems,
          },
        }
      : {}),
  };
}

export function buildFaqPageJsonLd(
  faqs: Array<Pick<FaqItem | InlineFaq, 'question' | 'answer'>>
): Record<string, unknown> | null {
  const cleanEntities = faqs
    .map((item) => {
      const q = item.question?.trim();
      const a = portableTextToPlainText(item.answer as PortableTextContent | string);
      if (!q || !a) return null;
      return {
        '@type': 'Question',
        name: q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: a,
        },
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (cleanEntities.length === 0) {
    return null;
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: cleanEntities,
  };
}

export function buildBreadcrumbListJsonLd(
  items: Array<{ label: string; href?: string }>,
  currentPath?: string
): Record<string, unknown> | null {
  const cleanItems = items.filter(
    (item) => Boolean(item && typeof item.label === 'string' && item.label.trim().length > 0)
  );
  if (cleanItems.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: cleanItems.map((item, idx) => {
      const targetPath = item.href || (idx === cleanItems.length - 1 ? currentPath : undefined);
      return {
        '@type': 'ListItem',
        position: idx + 1,
        name: item.label.trim(),
        ...(targetPath ? { item: buildCanonicalUrl(targetPath) } : {}),
      };
    }),
  };
}

export function buildAggregateRatingJsonLd(options: {
  itemReviewedName?: string;
  ratingValue?: string;
  reviewCount?: string;
  url?: string;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'TravelAgency',
    name: options.itemReviewedName || 'India World Wide Travel',
    url: options.url || SITE_URL,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: options.ratingValue || '4.9',
      reviewCount: options.reviewCount || '200',
      bestRating: '5',
      worstRating: '1',
    },
  };
}

export function buildArticleJsonLd(options: {
  guide: GuidePost;
  lang: Locale;
  pageUrl: string;
  brandName?: string;
}): Record<string, unknown> {
  const { guide, lang, pageUrl, brandName = 'India World Wide Travel' } = options;
  const imageUrl = buildImageUrl(guide.heroImage, { width: 1200 });

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.excerpt || guide.seo?.metaDescription || guide.title,
    url: pageUrl,
    inLanguage: lang,
    ...(guide.publishedAt ? { datePublished: guide.publishedAt } : {}),
    ...(imageUrl ? { image: imageUrl } : {}),
    author: {
      '@type': 'Person',
      name: guide.authorName || 'Bhagwan Soni',
    },
    publisher: {
      '@type': 'Organization',
      name: brandName,
      url: SITE_URL,
    },
  };
}

/**
 * Safely serializes JSON-LD so script tags cannot be terminated prematurely by `</script>`.
 */
export function serializeJsonLd(data: Record<string, unknown> | Record<string, unknown>[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
