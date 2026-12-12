export type Locale = 'en' | 'es'

export type TemplateKind =
  | 'home'
  | 'categoryHub'
  | 'categoryArchive'
  | 'tourPackage'
  | 'guidePost'
  | 'carAndDriver'
  | 'testimonial'
  | 'faq'
  | 'blogHub'
  | 'photoGallery'
  | 'videos'
  | 'contact'
  | 'customizedTour'
  | 'staticPage'

export interface DiscoveredUrl {
  url: string
  path: string
  locale: Locale
  template: TemplateKind
  source: 'sitemap' | 'nav-sweep' | 'seed' | 'hreflang' | 'pagination'
  pairedUrl?: string
}

export interface ImageValidationResult {
  url: string
  normalizedUrl: string
  ok: boolean
  status: number
  contentType?: string
  error?: string
}

export interface RawDayItem {
  dayNumber: number
  title: string
  descriptionHtml: string
}

export interface RawFaqItem {
  categoryLabel: string
  question: string
  answerHtml: string
}

export interface RawVehicleCard {
  name: string
  specs: string[]
  imageUrl?: string
  imageAlt?: string
}

export interface RawReviewCard {
  guestName: string
  visitDate: string
  rating: number
  headline: string
  quote: string
  source: 'tripadvisor' | 'google' | 'trustpilot' | 'direct'
}

export interface RawGalleryItem {
  mediaType: 'photo' | 'video'
  title: string
  imageUrl?: string
  imageAlt?: string
  youtubeId?: string
  youtubeUrl?: string
  broken?: boolean
}

export interface RawCustomizedTourOptions {
  hotelCategories: string[]
  interestOptions: string[]
  vehicleOptions: string[]
  formFields: Array<{ name: string; type: string; label: string }>
}

export interface ScrapedPage {
  url: string
  finalUrl: string
  path: string
  locale: Locale
  template: TemplateKind
  status: number
  error?: string
  title: string
  metaDescription: string
  canonical?: string
  hreflang: Record<string, string>
  h1: string
  jsonLdTypes: string[]
  routeStops: string[]
  countries: string[]
  durationLabel?: string
  priceDisplay?: string
  overviewHtml?: string
  highlights: string[]
  itineraryDays: RawDayItem[]
  inclusions: string[]
  exclusions: string[]
  suggestedVehicleNames: string[]
  heroImageUrl?: string
  cardImageUrl?: string
  cardImageAlt?: string
  categoryTagline?: string
  categoryTourHrefs: string[]
  tourCardMeta: Array<{
    url: string
    title: string
    durationLabel?: string
    imageUrl?: string
    imageAlt?: string
    routeText?: string
  }>
  introHtml?: string
  seoContentHtml?: string
  bodyHtml?: string
  publishedAt?: string
  authorName?: string
  excerpt?: string
  faqs: RawFaqItem[]
  vehicles: RawVehicleCard[]
  reviews: RawReviewCard[]
  galleryItems: RawGalleryItem[]
  customizedTourOptions?: RawCustomizedTourOptions
  offices?: Array<{ label: string; address: string; city?: string; postalCode?: string }>
  founderBioHtml?: string
  founderName?: string
  heroSubheadline?: string
  trustStats?: Array<{ value: string; label: string }>
  reviewLinks?: Record<string, string>
  navLinks?: Array<{ label: string; href: string }>
  footerLinks?: Array<{ label: string; href: string }>
  featuredTourPaths?: string[]
  untranslatedFragments: string[]
  brokenInlineImages: string[]
}

export interface RouteMapEntry {
  key: string
  template: TemplateKind
  enPath?: string
  esPath?: string
  enDocId?: string
  esDocId?: string
}

export interface ImageAuditSummary {
  totalChecked: number
  validAssets: number
  brokenAssets: Array<{
    url: string
    status: number
    contentType?: string
    error?: string
    usedOn: string[]
  }>
  blankNeedsPhotoDocs: Array<{ _id: string; _type: string; language: Locale; title: string; missingSlots: string[] }>
}
