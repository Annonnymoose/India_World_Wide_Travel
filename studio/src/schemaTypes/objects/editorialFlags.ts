import { defineField } from 'sanity'

/**
 * Shared editorial QA and migration tracking fields added across content schemas.
 */
export const editorialWorkflowFields = [
  defineField({
    name: 'legacyUrl',
    title: 'Legacy Live URL',
    type: 'url',
    group: 'editorial',
    readOnly: true,
    description: 'Original source URL scraped from indiaworldwidetravel.com.',
  }),
  defineField({
    name: 'needsContentReview',
    title: 'Needs Content Review',
    type: 'boolean',
    group: 'editorial',
    initialValue: false,
    description: 'Flagged automatically when itinerary days, copy, or localized fields are incomplete.',
  }),
  defineField({
    name: 'needsPhoto',
    title: 'Needs New Photo',
    type: 'boolean',
    group: 'editorial',
    initialValue: false,
    description: 'Flagged when replacement hero/editorial photos are left blank for fresh uploads.',
  }),
  defineField({
    name: 'migrationNotes',
    title: 'Migration & Editorial Notes',
    type: 'text',
    rows: 3,
    group: 'editorial',
    description: 'Automated warnings from the Stage 2 migration pipeline or team editor notes.',
  }),
]

/**
 * Reusable accessible image field factory (never forced required for editorial replacement slots).
 */
export function buildAccessibleImageField(
  name: string,
  title: string,
  group: string,
  description?: string
) {
  return defineField({
    name,
    title,
    type: 'image',
    group,
    description,
    options: { hotspot: true },
    fields: [
      defineField({
        name: 'alt',
        title: 'Alt Text',
        type: 'string',
        description: 'Descriptive text for screen readers and SEO (in this document’s language).',
      }),
      defineField({
        name: 'caption',
        title: 'Caption (Optional)',
        type: 'string',
      }),
    ],
  })
}
