export type Locale = 'en' | 'es';

export interface SanitySlug {
  _type?: 'slug';
  current: string;
}

export interface SanityImageDimensions {
  width: number;
  height: number;
  aspectRatio: number;
}

export interface SanityImageAsset {
  _id: string;
  url?: string;
  metadata?: {
    lqip?: string;
    dimensions?: SanityImageDimensions;
  };
}

export interface SanityImageField {
  _type?: 'image';
  asset?: {
    _ref?: string;
    _type?: 'reference';
  } & Partial<SanityImageAsset>;
  crop?: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  hotspot?: {
    x: number;
    y: number;
    height: number;
    width: number;
  };
  alt?: string;
  caption?: string;
}

export interface PortableTextMarkDef {
  _key: string;
  _type: string;
  href?: string;
  blank?: boolean;
  [key: string]: unknown;
}

export interface PortableTextSpan {
  _key: string;
  _type: 'span';
  text: string;
  marks?: string[];
}

export interface PortableTextBlock {
  _key: string;
  _type: string;
  style?: string;
  listItem?: 'bullet' | 'number' | string;
  level?: number;
  children?: PortableTextSpan[];
  markDefs?: PortableTextMarkDef[];
  [key: string]: unknown;
}

export type PortableTextContent = PortableTextBlock[];

export interface SeoFields {
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: SanityImageField | null;
  canonical?: string;
  schemaOrgType?: 'TouristTrip' | 'TravelAgency' | 'Article' | 'FAQPage' | 'WebPage';
  noIndex?: boolean;
}

export interface RedirectRule {
  _key?: string;
  source: string;
  destination: string;
  permanent: boolean;
}

export interface InlineFaq {
  _key?: string;
  question: string;
  answer: string;
}

export interface ItineraryDay {
  _key?: string;
  dayNumber: number;
  title: string;
  locations?: string;
  description?: PortableTextContent | null;
  mealsIncluded?: string;
  overnightCity?: string;
}

export interface TranslationRef {
  language: Locale;
  slug?: string | null;
  title?: string | null;
  _type?: string;
}

export interface EditorialMeta {
  legacyUrl?: string;
  needsContentReview?: boolean;
  needsPhoto?: boolean;
  migrationNotes?: string;
}

export interface OfficeLocation {
  _key?: string;
  label: string;
  address: string;
  city: string;
  postalCode?: string;
}

export interface NavLinkItem {
  _key?: string;
  label: string;
  href: string;
}

export interface TrustStat {
  _key?: string;
  value: string;
  label: string;
}

export interface ReviewLinks {
  tripadvisorUrl?: string;
  googleUrl?: string;
  trustpilotUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
}

export interface CustomizedTourOptions {
  hotelCategories?: string[];
  interestOptions?: string[];
  vehicleOptions?: string[];
}

export interface SiteSettings extends EditorialMeta {
  _id: string;
  _type: 'siteSettings';
  language: Locale;
  brandName: string;
  tagline?: string;
  founderName?: string;
  founderTitle?: string;
  founderBio?: PortableTextContent | null;
  founderPhoto?: SanityImageField | null;
  phone?: string;
  whatsappNumber?: string;
  whatsappDefaultMessage?: string;
  email?: string;
  offices?: OfficeLocation[];
  reviewLinks?: ReviewLinks;
  heroHeadline?: string;
  heroSubheadline?: string;
  heroMainImage?: SanityImageField | null;
  heroInsetImage?: SanityImageField | null;
  aboutSectionImage?: SanityImageField | null;
  trustStats?: TrustStat[];
  homeSeoContent?: PortableTextContent | null;
  primaryNav?: NavLinkItem[];
  footerLinks?: NavLinkItem[];
  customizedTourOptions?: CustomizedTourOptions;
  redirects?: RedirectRule[];
  seo?: SeoFields;
}

export interface TourCategory extends EditorialMeta {
  _id: string;
  _type: 'tourCategory';
  language: Locale;
  title: string;
  slug: string;
  shortTagline?: string;
  sortOrder?: number;
  introBody?: PortableTextContent | null;
  seoContent?: PortableTextContent | null;
  faqs?: FaqItem[];
  inlineFaqs?: InlineFaq[];
  heroImage?: SanityImageField | null;
  cardImage?: SanityImageField | null;
  seo?: SeoFields;
  tourCount?: number;
  translations?: TranslationRef[] | null;
}

export interface FleetVehicle extends EditorialMeta {
  _id: string;
  _type: 'fleetVehicle';
  language: Locale;
  name: string;
  slug: string;
  categoryTag?: string;
  seatingCapacity?: string;
  recommendedPax?: string;
  luggageCapacity?: string;
  priceRangeNote?: string;
  features?: string[];
  sortOrder?: number;
  image?: SanityImageField | null;
}

export interface FaqItem extends EditorialMeta {
  _id: string;
  _type: 'faqItem';
  language: Locale;
  question: string;
  answer: PortableTextContent | string;
  category?: string;
  sortOrder?: number;
}

export interface TourPackage extends EditorialMeta {
  _id: string;
  _type: 'tourPackage';
  language: Locale;
  title: string;
  slug: string;
  categories?: Array<{
    _id: string;
    title: string;
    slug: string;
  }>;
  durationLabel?: string;
  durationNights?: number;
  durationDays?: number;
  priceDisplay?: string;
  routeStops?: string[];
  countries?: string[];
  themes?: string[];
  featuredOnHome?: boolean;
  summary?: string;
  overviewBody?: PortableTextContent | null;
  highlights?: string[];
  itineraryDays?: ItineraryDay[];
  inclusions?: string[];
  exclusions?: string[];
  suggestedVehicles?: FleetVehicle[];
  faqs?: FaqItem[];
  inlineFaqs?: InlineFaq[];
  heroImage?: SanityImageField | null;
  cardImage?: SanityImageField | null;
  gallery?: SanityImageField[] | null;
  seo?: SeoFields;
  translations?: TranslationRef[] | null;
}

export interface GuidePost extends EditorialMeta {
  _id: string;
  _type: 'guidePost';
  language: Locale;
  title: string;
  slug: string;
  guideType?: string;
  publishedAt?: string;
  authorName?: string;
  excerpt?: string;
  body?: PortableTextContent | null;
  relatedTours?: Array<{
    _id: string;
    title: string;
    slug: string;
    durationLabel?: string;
    cardImage?: SanityImageField | null;
  }>;
  faqs?: FaqItem[];
  inlineFaqs?: InlineFaq[];
  heroImage?: SanityImageField | null;
  seo?: SeoFields;
  translations?: TranslationRef[] | null;
}

export interface Testimonial extends EditorialMeta {
  _id: string;
  _type: 'testimonial';
  language: Locale;
  guestName: string;
  guestOrigin?: string;
  headline?: string;
  quote: string;
  rating?: number;
  source?: string;
  sourceUrl?: string;
  visitDate?: string;
  tourTaken?: {
    _id: string;
    title: string;
    slug: string;
  } | null;
  featured?: boolean;
}

export interface MediaGalleryItem extends EditorialMeta {
  _id: string;
  _type: 'mediaGallery';
  language: Locale;
  mediaType: 'photo' | 'video';
  title: string;
  caption?: string;
  locationTag?: string;
  image?: SanityImageField | null;
  youtubeId?: string;
  youtubeUrl?: string;
  sortOrder?: number;
}

export interface StaticPage extends EditorialMeta {
  _id: string;
  _type: 'staticPage';
  language: Locale;
  title: string;
  slug: string;
  templateVariant?: string;
  body?: PortableTextContent | null;
  heroImage?: SanityImageField | null;
  seo?: SeoFields;
  translations?: TranslationRef[] | null;
}

export interface SanityDashboardCounts {
  siteSettings: { en: number; es: number };
  tourCategory: { en: number; es: number };
  tourPackage: { en: number; es: number };
  guidePost: { en: number; es: number };
  fleetVehicle: { en: number; es: number };
  testimonial: { en: number; es: number };
  faqItem: { en: number; es: number };
  mediaGallery: { en: number; es: number };
  staticPage: { en: number; es: number };
  needsPhotoCount: number;
  needsReviewCount: number;
}
