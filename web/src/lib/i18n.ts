import routeMapJson from '../../../scripts/migration/output/route-map-en-es.json';
import type { Locale, TranslationRef } from '@/types/sanity';

export interface RouteMapEntry {
  key: string;
  template: string;
  enPath: string;
  esPath: string;
  enDocId?: string;
  esDocId?: string;
}

export type StaticTemplateKey =
  | 'home'
  | 'categoryHub'
  | 'customizedTour'
  | 'carAndDriver'
  | 'testimonial'
  | 'faq'
  | 'blogHub'
  | 'photoGallery'
  | 'videos'
  | 'contact';

export const STATIC_HUB_ROUTES: Record<StaticTemplateKey, { en: string; es: string }> = {
  home: { en: '/', es: '/es' },
  categoryHub: { en: '/india-tour-packages', es: '/es/paquetes-turisticos-india' },
  customizedTour: { en: '/customized-tour', es: '/es/tour-personalizado-india' },
  carAndDriver: { en: '/car-and-driver-services', es: '/es/alquiler-de-coche-con-chofer-india' },
  testimonial: { en: '/testimonial', es: '/es/opiniones' },
  faq: { en: '/faq', es: '/es/preguntas-frecuentes' },
  blogHub: { en: '/blog', es: '/es/blog' },
  photoGallery: { en: '/photo-gallery', es: '/es/galeria-de-fotos' },
  videos: { en: '/videos', es: '/es/videos' },
  contact: { en: '/contact-us', es: '/es/contacto' },
};

/**
 * Reserved top-level slugs so root dynamic routes (`src/pages/[slug].astro`)
 * never collide with Astro static hubs, prefixes, or bilingual endpoints.
 */
export const RESERVED_EN_ROOT_SLUGS = new Set<string>([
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
]);

/**
 * Reserved `/es/*` slugs so `src/pages/es/[slug].astro` never collides with
 * Spanish static hubs, category/tour archives, or utility pages.
 */
export const RESERVED_ES_SLUGS = new Set<string>([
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
]);

export function isReservedEnRootSlug(slug: string): boolean {
  return RESERVED_EN_ROOT_SLUGS.has(slug.replace(/^\/+|\/+$/g, '').toLowerCase());
}

export function isReservedEsSlug(slug: string): boolean {
  return RESERVED_ES_SLUGS.has(slug.replace(/^\/+|\/+$/g, '').toLowerCase());
}

/**
 * Sanity `staticPage` slugs served by dedicated interactive hub pages rather than `/page/[slug]`.
 */
export const STATIC_PAGE_DEDICATED_HUB_SLUGS = new Set<string>([
  'contact-us',
  'customized-tour',
  'contacto',
  'tour-personalizado-india',
]);

const routeMapEntries = routeMapJson as RouteMapEntry[];
const enToEsMap = new Map<string, string>();
const esToEnMap = new Map<string, string>();

export function normalizeRoutePath(pathname: string): string {
  const withoutOrigin = pathname.replace(/^https?:\/\/[^/]+/i, '');
  const withoutHashOrQuery = withoutOrigin.split('#')[0].split('?')[0];
  let clean = withoutHashOrQuery.trim();

  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }

  // Handle Astro build.format: 'file' `.html` suffixes if encountered via Astro.url
  clean = clean.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '');

  if (clean.length > 1) {
    clean = clean.replace(/\/+$/, '');
  }

  return clean || '/';
}

for (const entry of routeMapEntries) {
  const enNorm = normalizeRoutePath(entry.enPath);
  const esNorm = normalizeRoutePath(entry.esPath);
  enToEsMap.set(enNorm, esNorm);
  esToEnMap.set(esNorm, enNorm);
}

for (const hub of Object.values(STATIC_HUB_ROUTES)) {
  const enNorm = normalizeRoutePath(hub.en);
  const esNorm = normalizeRoutePath(hub.es);
  enToEsMap.set(enNorm, esNorm);
  esToEnMap.set(esNorm, enNorm);
}

export function getLocaleFromPath(pathname: string): Locale {
  const normalized = normalizeRoutePath(pathname);
  return normalized === '/es' || normalized.startsWith('/es/') ? 'es' : 'en';
}

export function getLocalizedStaticPath(key: StaticTemplateKey, lang: Locale): string {
  return STATIC_HUB_ROUTES[key][lang];
}

const TOP_LEVEL_STATIC_SLUGS = new Set<string>([
  'customized-tour',
  'tour-personalizado-india',
  'contact-us',
  'contacto',
]);

export function getDocumentPath(
  docType: 'tourCategory' | 'tourPackage' | 'guidePost' | 'staticPage' | string,
  slug: string,
  lang: Locale
): string {
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '');

  switch (docType) {
    case 'tourCategory':
      return lang === 'es' ? `/es/circuitos/${cleanSlug}` : `/packages/${cleanSlug}`;
    case 'tourPackage':
      return lang === 'es' ? `/es/circuito/${cleanSlug}` : `/package/${cleanSlug}`;
    case 'staticPage':
      if (TOP_LEVEL_STATIC_SLUGS.has(cleanSlug)) {
        return lang === 'es' ? `/es/${cleanSlug}` : `/${cleanSlug}`;
      }
      return lang === 'es' ? `/es/pagina/${cleanSlug}` : `/page/${cleanSlug}`;
    case 'guidePost':
    default:
      return lang === 'es' ? `/es/${cleanSlug}` : `/${cleanSlug}`;
  }
}

export interface AlternateLocaleResult {
  url: string;
  targetLang: Locale;
  isTranslated: boolean;
}

/**
 * Resolves the target EN <-> ES locale URL with Option A strict parity:
 * 1) Sanity `translation.metadata` twin (when available on single-document pages)
 * 2) Exact pair in migrated `route-map-en-es.json` (188 verified hubs & documents)
 * 3) Safe locale root fallback (`/es` or `/`) marked `isTranslated: false` so untranslated
 *    EN-only routes never emit broken `/es/...` 404 links or false `hreflang="es"` tags.
 */
export function getAlternateLocaleUrl(
  currentPath: string,
  currentLang: Locale,
  translations?: TranslationRef[] | null
): AlternateLocaleResult {
  const targetLang: Locale = currentLang === 'en' ? 'es' : 'en';
  const normalized = normalizeRoutePath(currentPath);

  // 1) Dynamic Sanity translation twin lookup
  if (Array.isArray(translations) && translations.length > 0) {
    const match = translations.find(
      (item) => item?.language === targetLang && typeof item.slug === 'string' && item.slug.trim().length > 0
    );
    if (match?.slug) {
      return {
        url: getDocumentPath(match._type || 'guidePost', match.slug, targetLang),
        targetLang,
        isTranslated: true,
      };
    }
  }

  // 2) Static hub & migration route-map lookup
  const mapped = currentLang === 'en' ? enToEsMap.get(normalized) : esToEnMap.get(normalized);
  if (mapped) {
    return {
      url: mapped,
      targetLang,
      isTranslated: true,
    };
  }

  // 3) Option A fallback (untranslated page links back to opposite language home)
  return {
    url: targetLang === 'es' ? '/es' : '/',
    targetLang,
    isTranslated: false,
  };
}

/**
 * Builds an encoded WhatsApp Click-to-Chat URL pre-filled with the active tour/page context.
 */
export function buildWhatsAppUrl(options: {
  phone?: string;
  lang: Locale;
  pageTitle?: string;
  customMessage?: string;
}): string {
  const cleanDigits = (options.phone || '+91-9413901196').replace(/[^\d]/g, '');
  const titleContext = options.pageTitle?.trim();

  const defaultText =
    options.lang === 'es'
      ? titleContext
        ? `Hola equipo de India World Wide Travel, me interesa recibir información sobre: ${titleContext}`
        : 'Hola equipo de India World Wide Travel, me gustaría planificar un viaje privado por India.'
      : titleContext
        ? `Hello India World Wide Travel team, I would like details about: ${titleContext}`
        : 'Hello India World Wide Travel team, I would like help planning a private tour in India.';

  const text = encodeURIComponent(options.customMessage?.trim() || defaultText);
  return `https://wa.me/${cleanDigits}?text=${text}`;
}

export interface UiChromeDictionary {
  skipToContent: string;
  languageLabel: string;
  switchLanguageLabel: string;
  switchLanguageShort: string;
  enquireNow: string;
  headerTours: string;
  headerCarDriver: string;
  headerGuides: string;
  headerAbout: string;
  headerContact: string;
  headerEnquire: string;
  whatsappUs: string;
  customizeTrip: string;
  allPackages: string;
  carAndDriver: string;
  testimonials: string;
  faq: string;
  blog: string;
  aboutUs: string;
  contact: string;
  gallery: string;
  videos: string;
  home: string;
  menuToggle: string;
  footerExplore: string;
  footerTrust: string;
  footerOffices: string;
  footerLegal: string;
  footerCopyright: string;
  modalTitle: string;
  modalSubtitle: string;
  formName: string;
  formEmail: string;
  formCountry: string;
  formPhone: string;
  formArrivalDate: string;
  formDays: string;
  formAdults: string;
  formChildren: string;
  formVehiclePreference: string;
  formHotelCategory: string;
  formMessage: string;
  formSubmit: string;
  formSending: string;
  formSuccessTitle: string;
  formSuccessBody: string;
  formErrorBody: string;
  formNoKeyTitle: string;
  formNoKeyBody: string;
  formContextLabel: string;
  closeModal: string;
  viewTour: string;
  exploreCategory: string;
  popularTours: string;
  featuredCategories: string;
  allCategoriesCta: string;
  readGuide: string;
  breadcrumbsHome: string;
  searchPlaceholder: string;
  filterAllDurations: string;
  filterDayTrip: string;
  filterShort: string;
  filterClassic: string;
  filterGrand: string;
  sortLabel: string;
  sortFeatured: string;
  sortDurationAsc: string;
  sortDurationDesc: string;
  toursShownLabel: string;
  noMatchingTours: string;
  resetFilters: string;
  dayByDayHeading: string;
  expandAllDays: string;
  collapseAllDays: string;
  inclusionsHeading: string;
  exclusionsHeading: string;
  suggestedVehiclesHeading: string;
  galleryHeading: string;
  relatedToursHeading: string;
  faqHeading: string;
  overviewHeading: string;
  highlightsHeading: string;
  readingTimeSuffix: string;
  emptyItineraryDayNote: string;
  emptyGuideNotice: string;
  fleetPreviewHeading: string;
  reviewsHeading: string;
  hostSectionEyebrow: string;
  privateCarBadge: string;
  enquireForVehicle: string;
  faqSearchPlaceholder: string;
  allTopics: string;
  noMatchingFaqs: string;
  resetSearch: string;
  blogSearchPlaceholder: string;
  loadMoreGuides: string;
  guidesShownLabel: string;
  ofLabel: string;
  noMatchingGuides: string;
  playVideoLabel: string;
  watchOnYouTube: string;
  emptyStaticPageNotice: string;
  customPlannerSubmit: string;
  contactFormSubmit: string;
  arrivalPlaceLabel: string;
  interestsLabel: string;
  selectPlaceholder: string;
}

export const UI_STRINGS: Record<Locale, UiChromeDictionary> = {
  en: {
    skipToContent: 'Skip to main content',
    languageLabel: 'English',
    switchLanguageLabel: 'Español',
    switchLanguageShort: 'ES',
    enquireNow: 'Enquire Now',
    headerTours: 'Tours',
    headerCarDriver: 'Car & Driver',
    headerGuides: 'Guides',
    headerAbout: 'About Us',
    headerContact: 'Contact',
    headerEnquire: 'Enquire Now',
    whatsappUs: 'WhatsApp Us',
    customizeTrip: 'Customize Your Tour',
    allPackages: 'Tour Packages',
    carAndDriver: 'Car & Driver',
    testimonials: 'Testimonials',
    faq: 'FAQ',
    blog: 'Travel Guides',
    aboutUs: 'About Us',
    contact: 'Contact Us',
    gallery: 'Photo Gallery',
    videos: 'Videos',
    home: 'Home',
    menuToggle: 'Open navigation menu',
    footerExplore: 'Explore India',
    footerTrust: 'Travel With Confidence',
    footerOffices: 'Our Offices',
    footerLegal: 'Policies & Information',
    footerCopyright: 'India World Wide Travel. Private car & driver tours hosted from Jaipur.',
    modalTitle: 'Plan Your Private India Journey',
    modalSubtitle: 'Personal response from Bhagwan Soni & team within 24 hours — no obligation.',
    formName: 'Full Name',
    formEmail: 'Email Address',
    formCountry: 'Country of Residence',
    formPhone: 'WhatsApp / Phone Number',
    formArrivalDate: 'Preferred Travel Dates',
    formDays: 'Number of Days',
    formAdults: 'Adults',
    formChildren: 'Children',
    formVehiclePreference: 'Preferred Vehicle',
    formHotelCategory: 'Preferred Hotel Category',
    formMessage: 'Trip Notes, Cities or Special Requests',
    formSubmit: 'Send Private Tour Enquiry',
    formSending: 'Sending your enquiry…',
    formSuccessTitle: 'Thank you — your enquiry is with Bhagwan Soni & team.',
    formSuccessBody: 'We typically reply within 24 hours with a tailored day-by-day itinerary and transparent private-car quote.',
    formErrorBody: 'We could not submit the form automatically right now. Please reach us directly on WhatsApp or email below.',
    formNoKeyTitle: 'Direct WhatsApp & Email Booking Desk',
    formNoKeyBody: 'Online form delivery key is not configured in this preview. Message our Jaipur desk directly on WhatsApp or email — your trip details are ready below.',
    formContextLabel: 'Enquiring about',
    closeModal: 'Close enquiry dialog',
    viewTour: 'View Itinerary',
    exploreCategory: 'Explore Tours',
    popularTours: 'Handpicked Private Tours',
    featuredCategories: 'Browse by Region & Travel Style',
    allCategoriesCta: 'View All Tour Categories',
    readGuide: 'Read Guide',
    breadcrumbsHome: 'Home',
    searchPlaceholder: 'Search cities, monuments or tour titles…',
    filterAllDurations: 'All Durations',
    filterDayTrip: 'Day Trips (1 Day)',
    filterShort: 'Short Trips (2–5 Days)',
    filterClassic: 'Classic Tours (6–10 Days)',
    filterGrand: 'Grand Journeys (11+ Days)',
    sortLabel: 'Sort by',
    sortFeatured: 'Recommended',
    sortDurationAsc: 'Duration: Short to Long',
    sortDurationDesc: 'Duration: Long to Short',
    toursShownLabel: 'tours shown',
    noMatchingTours: 'No tours match those filters yet. Try clearing a filter or ask us to tailor a custom route.',
    resetFilters: 'Show All Tours',
    dayByDayHeading: 'Day-by-Day Private Itinerary',
    expandAllDays: 'Expand All Days',
    collapseAllDays: 'Collapse All',
    inclusionsHeading: 'Included in Your Tour',
    exclusionsHeading: 'Not Included',
    suggestedVehiclesHeading: 'Recommended Private Vehicles',
    galleryHeading: 'Tour Photo Highlights',
    relatedToursHeading: 'Similar Private Tours You May Enjoy',
    faqHeading: 'Frequently Asked Questions',
    overviewHeading: 'Tour Overview',
    highlightsHeading: 'Experience Highlights',
    readingTimeSuffix: 'min read',
    emptyItineraryDayNote: 'Private chauffeur sightseeing and flexible pacing included for this day; contact us for our detailed hourly schedule.',
    emptyGuideNotice: 'Detailed travel notes for this destination are being updated by our Jaipur specialists. Message us anytime for live local advice.',
    fleetPreviewHeading: 'Comfortable Private Cars & Expert Chauffeurs',
    reviewsHeading: 'Trusted by Families & Couples Worldwide',
    hostSectionEyebrow: 'Meet Your Host · 10+ Years in Jaipur',
    privateCarBadge: '100% Private Car & Driver',
    enquireForVehicle: 'Enquire for This Vehicle',
    faqSearchPlaceholder: 'Search questions (visas, cars, hotels, tipping…)',
    allTopics: 'All Topics',
    noMatchingFaqs: 'No questions match your search yet. Try clearing the search or message us below.',
    resetSearch: 'Clear Search',
    blogSearchPlaceholder: 'Search destinations, travel tips or fleet guides…',
    loadMoreGuides: 'Load More Guides',
    guidesShownLabel: 'guides shown',
    ofLabel: 'of',
    noMatchingGuides: 'No guides match your search yet. Try another keyword or clear filters.',
    playVideoLabel: 'Play video',
    watchOnYouTube: 'Watch on YouTube',
    emptyStaticPageNotice: 'Updated information for this page is currently being refreshed by our team — reach out directly anytime for full details.',
    customPlannerSubmit: 'Request My Tailored Itinerary',
    contactFormSubmit: 'Send Message to Our Team',
    arrivalPlaceLabel: 'Arrival City / Airport',
    interestsLabel: 'Sightseeing & Experience Interests',
    selectPlaceholder: 'Select an option…',
  },
  es: {
    skipToContent: 'Ir al contenido principal',
    languageLabel: 'Español',
    switchLanguageLabel: 'English',
    switchLanguageShort: 'EN',
    enquireNow: 'Solicitar Presupuesto',
    headerTours: 'Tours',
    headerCarDriver: 'Coche y Chofer',
    headerGuides: 'Guías',
    headerAbout: 'Nosotros',
    headerContact: 'Contacto',
    headerEnquire: 'Consultar',
    whatsappUs: 'WhatsApp',
    customizeTrip: 'Tour Personalizado',
    allPackages: 'Circuitos por India',
    carAndDriver: 'Coche con Chofer',
    testimonials: 'Opiniones',
    faq: 'Preguntas Frecuentes',
    blog: 'Guías de Viaje',
    aboutUs: 'Sobre Nosotros',
    contact: 'Contacto',
    gallery: 'Galería de Fotos',
    videos: 'Videos',
    home: 'Inicio',
    menuToggle: 'Abrir menú de navegación',
    footerExplore: 'Explora la India',
    footerTrust: 'Viaja con Confianza',
    footerOffices: 'Nuestras Oficinas',
    footerLegal: 'Políticas e Información',
    footerCopyright: 'India World Wide Travel. Circuitos privados con chofer desde Jaipur.',
    modalTitle: 'Diseña tu Viaje Privado a India',
    modalSubtitle: 'Respuesta personalizada en español de Bhagwan Soni y nuestro equipo en 24 horas.',
    formName: 'Nombre Completo',
    formEmail: 'Correo Electrónico',
    formCountry: 'País de Residencia',
    formPhone: 'WhatsApp / Teléfono',
    formArrivalDate: 'Fechas Estimadas de Viaje',
    formDays: 'Número de Días',
    formAdults: 'Adultos',
    formChildren: 'Niños',
    formVehiclePreference: 'Vehículo Preferido',
    formHotelCategory: 'Categoría de Hotel Preferida',
    formMessage: 'Notas del Viaje, Ciudades o Peticiones Especiales',
    formSubmit: 'Enviar Solicitud de Viaje',
    formSending: 'Enviando solicitud…',
    formSuccessTitle: '¡Gracias! Tu consulta ha llegado a Bhagwan Soni y nuestro equipo.',
    formSuccessBody: 'Normalmente respondemos en menos de 24 horas con tu itinerario detallado y presupuesto transparente.',
    formErrorBody: 'No pudimos enviar el formulario automáticamente ahora mismo. Escríbenos directamente por WhatsApp o correo electrónico.',
    formNoKeyTitle: 'Atención Directa por WhatsApp y Correo',
    formNoKeyBody: 'La clave de envío automático no está configurada en esta vista previa. Escríbenos directamente por WhatsApp o correo con tus detalles abajo.',
    formContextLabel: 'Consulta sobre',
    closeModal: 'Cerrar ventana de consulta',
    viewTour: 'Ver Itinerario',
    exploreCategory: 'Ver Circuitos',
    popularTours: 'Circuitos Privados Recomendados',
    featuredCategories: 'Explorar por Región y Estilo de Viaje',
    allCategoriesCta: 'Ver Todas las Categorías',
    readGuide: 'Leer Guía',
    breadcrumbsHome: 'Inicio',
    searchPlaceholder: 'Buscar ciudades, monumentos o circuitos…',
    filterAllDurations: 'Todas las Duraciones',
    filterDayTrip: 'Excursiones (1 Día)',
    filterShort: 'Escapadas (2–5 Días)',
    filterClassic: 'Circuitos Clásicos (6–10 Días)',
    filterGrand: 'Grandes Viajes (11+ Días)',
    sortLabel: 'Ordenar por',
    sortFeatured: 'Recomendados',
    sortDurationAsc: 'Duración: Menor a Mayor',
    sortDurationDesc: 'Duración: Mayor a Menor',
    toursShownLabel: 'circuitos mostrados',
    noMatchingTours: 'No hay circuitos con estos filtros. Prueba a limpiar el filtro o pídenos un viaje a medida.',
    resetFilters: 'Mostrar Todos',
    dayByDayHeading: 'Itinerario Privado Día por Día',
    expandAllDays: 'Abrir Todos los Días',
    collapseAllDays: 'Contraer Todos',
    inclusionsHeading: 'Incluido en tu Circuito',
    exclusionsHeading: 'No Incluido',
    suggestedVehiclesHeading: 'Vehículos Privados Recomendados',
    galleryHeading: 'Galería del Circuito',
    relatedToursHeading: 'Otros Circuitos Privados Similares',
    faqHeading: 'Preguntas Frecuentes',
    overviewHeading: 'Resumen del Circuito',
    highlightsHeading: 'Puntos Destacados',
    readingTimeSuffix: 'min de lectura',
    emptyItineraryDayNote: 'Visitas privadas con chófer y ritmo flexible incluidas este día; consúltanos para ver el horario detallado.',
    emptyGuideNotice: 'Nuestro equipo en Jaipur está actualizando esta guía. Escríbenos en cualquier momento para recibir consejos locales actualizados.',
    fleetPreviewHeading: 'Vehículos Privados Confortables y Chóferes Expertos',
    reviewsHeading: 'La Confianza de Familias y Parejas de Todo el Mundo',
    hostSectionEyebrow: 'Tu Anfitrión · Más de 10 Años en Jaipur',
    privateCarBadge: '100% Coche Privado con Chófer',
    enquireForVehicle: 'Consultar Este Vehículo',
    faqSearchPlaceholder: 'Buscar preguntas (visados, coche, hoteles, propinas…)',
    allTopics: 'Todos los Temas',
    noMatchingFaqs: 'No hay preguntas que coincidan con tu búsqueda. Limpia el filtro o consúltanos abajo.',
    resetSearch: 'Limpiar Búsqueda',
    blogSearchPlaceholder: 'Buscar destinos, consejos o guías de vehículos…',
    loadMoreGuides: 'Cargar Más Guías',
    guidesShownLabel: 'guías mostradas',
    ofLabel: 'de',
    noMatchingGuides: 'Ninguna guía coincide con tu búsqueda. Prueba otro término o limpia el filtro.',
    playVideoLabel: 'Reproducir video',
    watchOnYouTube: 'Ver en YouTube',
    emptyStaticPageNotice: 'Estamos actualizando el contenido detallado de esta sección — contáctanos por WhatsApp o correo si necesitas información inmediata.',
    customPlannerSubmit: 'Solicitar Mi Itinerario a Medida',
    contactFormSubmit: 'Enviar Mensaje a Nuestro Equipo',
    arrivalPlaceLabel: 'Ciudad o Aeropuerto de Llegada',
    interestsLabel: 'Intereses y Experiencias Preferidas',
    selectPlaceholder: 'Selecciona una opción…',
  },
};
