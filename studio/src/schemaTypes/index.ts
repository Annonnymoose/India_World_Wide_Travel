import { seo } from './objects/seo'
import { redirect } from './objects/redirect'
import { itineraryDay } from './objects/itineraryDay'
import { inlineFaq } from './objects/inlineFaq'

import { tourPackage } from './documents/tourPackage'
import { tourCategory } from './documents/tourCategory'
import { guidePost } from './documents/guidePost'
import { fleetVehicle } from './documents/fleetVehicle'
import { testimonial } from './documents/testimonial'
import { faqItem } from './documents/faqItem'
import { mediaGallery } from './documents/mediaGallery'
import { staticPage } from './documents/staticPage'
import { siteSettings } from './documents/siteSettings'

export const TRANSLATABLE_SCHEMA_TYPES = [
  'tourPackage',
  'tourCategory',
  'guidePost',
  'fleetVehicle',
  'testimonial',
  'faqItem',
  'mediaGallery',
  'staticPage',
  'siteSettings',
] as const

export const schemaTypes = [
  // Objects
  seo,
  redirect,
  itineraryDay,
  inlineFaq,

  // Translatable Documents
  tourPackage,
  tourCategory,
  guidePost,
  fleetVehicle,
  testimonial,
  faqItem,
  mediaGallery,
  staticPage,
  siteSettings,
]
