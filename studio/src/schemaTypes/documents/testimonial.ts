import { defineField, defineType } from 'sanity'
import { CommentIcon } from '@sanity/icons'
import { editorialWorkflowFields } from '../objects/editorialFlags'

export const testimonial = defineType({
  name: 'testimonial',
  title: 'Testimonial',
  type: 'document',
  icon: CommentIcon,
  groups: [
    { name: 'content', title: 'Review Content', default: true },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'guestName',
      title: 'Guest Name',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'guestOrigin',
      title: 'Guest Country / City',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'headline',
      title: 'Review Headline',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'quote',
      title: 'Review Text',
      type: 'text',
      rows: 4,
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'rating',
      title: 'Star Rating (1–5)',
      type: 'number',
      group: 'content',
      initialValue: 5,
      validation: (Rule) => Rule.required().min(1).max(5),
    }),
    defineField({
      name: 'source',
      title: 'Review Platform',
      type: 'string',
      group: 'content',
      initialValue: 'tripadvisor',
      options: {
        list: [
          { title: 'TripAdvisor', value: 'tripadvisor' },
          { title: 'Google', value: 'google' },
          { title: 'Trustpilot', value: 'trustpilot' },
          { title: 'Direct Email', value: 'direct' },
        ],
      },
    }),
    defineField({
      name: 'sourceUrl',
      title: 'Original Review URL',
      type: 'url',
      group: 'content',
    }),
    defineField({
      name: 'visitDate',
      title: 'Visit / Post Date',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'tourTaken',
      title: 'Tour Taken (Optional)',
      type: 'reference',
      group: 'content',
      to: [{ type: 'tourPackage' }],
    }),
    defineField({
      name: 'featured',
      title: 'Feature on Homepage',
      type: 'boolean',
      group: 'content',
      initialValue: false,
    }),
    ...editorialWorkflowFields,
  ],
  preview: {
    select: {
      guestName: 'guestName',
      language: 'language',
      rating: 'rating',
      source: 'source',
      headline: 'headline',
    },
    prepare({ guestName, language, rating, source, headline }) {
      return {
        title: `${guestName || 'Guest'} (${rating ?? 5}★)`,
        subtitle: [(language || 'en').toUpperCase(), source || 'tripadvisor', headline].filter(Boolean).join(' · '),
      }
    },
  },
})
