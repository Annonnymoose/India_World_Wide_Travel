import { defineArrayMember, defineField, defineType } from 'sanity'
import { PackageIcon } from '@sanity/icons'
import { isUniqueAcrossSameLanguage } from '../../lib/slugValidation'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const tourPackage = defineType({
  name: 'tourPackage',
  title: 'Tour Package',
  type: 'document',
  icon: PackageIcon,
  groups: [
    { name: 'content', title: 'Overview & Itinerary', default: true },
    { name: 'media', title: 'Photos' },
    { name: 'logistics', title: 'Inclusions & Fleet' },
    { name: 'seo', title: 'SEO' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'title',
      title: 'Tour Title',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      description: 'URL segment under /package/[slug] (EN) or /es/circuito/[slug] (ES).',
      options: {
        source: 'title',
        maxLength: 140,
        isUnique: isUniqueAcrossSameLanguage,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'categories',
      title: 'Tour Categories',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'tourCategory' }] })],
    }),
    defineField({
      name: 'durationLabel',
      title: 'Duration Label',
      type: 'string',
      group: 'content',
      placeholder: 'e.g. 08 Nights / 09 Days',
    }),
    defineField({
      name: 'durationNights',
      title: 'Nights',
      type: 'number',
      group: 'content',
    }),
    defineField({
      name: 'durationDays',
      title: 'Days',
      type: 'number',
      group: 'content',
    }),
    defineField({
      name: 'priceDisplay',
      title: 'Price Display',
      type: 'string',
      group: 'content',
      initialValue: 'On Request',
    }),
    defineField({
      name: 'routeStops',
      title: 'Route Stops',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'countries',
      title: 'Countries',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'string' })],
      initialValue: ['India'],
    }),
    defineField({
      name: 'themes',
      title: 'Traveler Themes / Filters',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'string' })],
      options: {
        list: [
          { title: 'Families', value: 'family' },
          { title: 'Couples & Honeymoon', value: 'honeymoon' },
          { title: 'Heritage & Palaces', value: 'heritage' },
          { title: 'Luxury', value: 'luxury' },
          { title: 'Wildlife & Safari', value: 'wildlife' },
          { title: 'Spiritual & Wellness', value: 'spiritual' },
          { title: 'Same-Day Tour', value: 'same-day' },
          { title: 'Festival Tour', value: 'festival' },
        ],
      },
    }),
    defineField({
      name: 'featuredOnHome',
      title: 'Feature on Homepage',
      type: 'boolean',
      group: 'content',
      initialValue: false,
    }),
    defineField({
      name: 'summary',
      title: 'Short Card Summary',
      type: 'text',
      rows: 3,
      group: 'content',
    }),
    defineField({
      name: 'overviewBody',
      title: 'Tour Overview',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    defineField({
      name: 'highlights',
      title: 'Highlights',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'itineraryDays',
      title: 'Day-by-Day Itinerary',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'itineraryDay' })],
    }),
    defineField({
      name: 'inclusions',
      title: 'Inclusions',
      type: 'array',
      group: 'logistics',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'exclusions',
      title: 'Exclusions',
      type: 'array',
      group: 'logistics',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'suggestedVehicles',
      title: 'Suggested Private Vehicles',
      type: 'array',
      group: 'logistics',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'fleetVehicle' }] })],
    }),
    defineField({
      name: 'faqs',
      title: 'Global FAQs (Shared)',
      type: 'array',
      group: 'logistics',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'faqItem' }] })],
    }),
    defineField({
      name: 'inlineFaqs',
      title: 'Tour-Specific FAQs',
      type: 'array',
      group: 'logistics',
      of: [defineArrayMember({ type: 'inlineFaq' })],
    }),
    buildAccessibleImageField(
      'heroImage',
      'Hero Banner Photo',
      'media',
      'Optional wide banner photo (16:9). Left blank if awaiting new replacement photo.'
    ),
    buildAccessibleImageField(
      'cardImage',
      'Tour Card Photo',
      'media',
      'Migrated tour archive card photo (16:10).'
    ),
    defineField({
      name: 'gallery',
      title: 'Tour Photo Gallery',
      type: 'array',
      group: 'media',
      of: [
        defineArrayMember({
          type: 'image',
          options: { hotspot: true },
          fields: [
            defineField({ name: 'alt', title: 'Alt Text', type: 'string' }),
            defineField({ name: 'caption', title: 'Caption', type: 'string' }),
          ],
        }),
      ],
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
      group: 'seo',
    }),
    ...editorialWorkflowFields,
  ],
  preview: {
    select: {
      title: 'title',
      language: 'language',
      durationLabel: 'durationLabel',
      needsContentReview: 'needsContentReview',
      needsPhoto: 'needsPhoto',
      media: 'cardImage',
    },
    prepare({ title, language, durationLabel, needsContentReview, needsPhoto, media }) {
      const flags = [
        language ? language.toUpperCase() : 'EN',
        durationLabel || null,
        needsContentReview ? 'REVIEW' : null,
        needsPhoto ? 'NEEDS PHOTO' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      return {
        title: title || 'Untitled Tour',
        subtitle: flags,
        media,
      }
    },
  },
})
