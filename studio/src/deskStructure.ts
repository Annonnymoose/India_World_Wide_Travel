import type { StructureBuilder } from 'sanity/structure'
import {
  WarningOutlineIcon,
  ImageIcon,
  EarthGlobeIcon,
  TranslateIcon,
  CogIcon,
  DocumentTextIcon,
  PackageIcon,
  TagIcon,
  RocketIcon,
  CommentIcon,
  HelpCircleIcon,
  ImagesIcon,
} from '@sanity/icons'

const LANGUAGE_SECTION_TYPES = [
  { type: 'tourPackage', title: 'Tour Packages', icon: PackageIcon },
  { type: 'tourCategory', title: 'Tour Categories', icon: TagIcon },
  { type: 'guidePost', title: 'Guides & Blog Posts', icon: DocumentTextIcon },
  { type: 'fleetVehicle', title: 'Fleet Vehicles', icon: RocketIcon },
  { type: 'testimonial', title: 'Testimonials', icon: CommentIcon },
  { type: 'faqItem', title: 'FAQs', icon: HelpCircleIcon },
  { type: 'mediaGallery', title: 'Media Gallery', icon: ImagesIcon },
  { type: 'staticPage', title: 'Static Pages', icon: DocumentTextIcon },
  { type: 'siteSettings', title: 'Site Settings', icon: CogIcon },
] as const

const buildLanguageBranch = (S: StructureBuilder, lang: 'en' | 'es', label: string) =>
  S.listItem()
    .title(label)
    .icon(lang === 'en' ? EarthGlobeIcon : TranslateIcon)
    .child(
      S.list()
        .title(label)
        .items(
          LANGUAGE_SECTION_TYPES.map((item) =>
            S.listItem()
              .title(`${item.title} (${lang.toUpperCase()})`)
              .icon(item.icon)
              .child(
                S.documentList()
                  .title(`${item.title} — ${lang === 'en' ? 'English' : 'Español'}`)
                  .filter('_type == $type && language == $lang')
                  .params({ type: item.type, lang })
              )
          )
        )
    )

export const structure = (S: StructureBuilder) =>
  S.list()
    .title('Content Studio')
    .items([
      // Editorial QA Queues
      S.listItem()
        .title('Needs Content Review')
        .icon(WarningOutlineIcon)
        .child(
          S.documentList()
            .title('Needs Content Review (Missing Days / Copy Check)')
            .filter('needsContentReview == true')
            .defaultOrdering([{ field: '_type', direction: 'asc' }])
        ),

      S.listItem()
        .title('Needs New Photos')
        .icon(ImageIcon)
        .child(
          S.documentList()
            .title('Needs New Photos (Blank / Replacement Slots)')
            .filter('needsPhoto == true')
            .defaultOrdering([{ field: '_type', direction: 'asc' }])
        ),

      S.divider(),

      // Language Split Queues
      buildLanguageBranch(S, 'en', 'English Content'),
      buildLanguageBranch(S, 'es', 'Spanish Content'),

      S.divider(),

      // Direct All-Documents Access (hides internal translation.metadata clutter)
      ...S.documentTypeListItems().filter(
        (listItem) => !['translation.metadata'].includes(listItem.getId() ?? '')
      ),
    ])
