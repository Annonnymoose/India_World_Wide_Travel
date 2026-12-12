import { defineArrayMember, defineField, defineType } from 'sanity'
import { TagIcon } from '@sanity/icons'
import { isUniqueAcrossSameLanguage } from '../../lib/slugValidation'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const tourCategory = defineType({
  name: 'tourCategory',
  title: 'Tour Category',
  type: 'document',
  icon: TagIcon,
  groups: [
    { name: 'content', title: 'Category Copy', default: true },
    { name: 'media', title: 'Photos' },
    { name: 'seo', title: 'SEO' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'title',
      title: 'Category Title',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      description: 'URL segment under /packages/[slug] (EN) or /es/circuitos/[slug] (ES).',
      options: {
        source: 'title',
        maxLength: 120,
        isUnique: isUniqueAcrossSameLanguage,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'shortTagline',
      title: 'Card Tagline',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'sortOrder',
      title: 'Display Order',
      type: 'number',
      group: 'content',
      initialValue: 10,
    }),
    defineField({
      name: 'introBody',
      title: 'Category Intro Copy',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    defineField({
      name: 'seoContent',
      title: 'Extended Category Guide (Collapsible)',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    defineField({
      name: 'faqs',
      title: 'Global FAQs (Shared)',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'faqItem' }] })],
    }),
    defineField({
      name: 'inlineFaqs',
      title: 'Category-Specific FAQs',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'inlineFaq' })],
    }),
    buildAccessibleImageField(
      'heroImage',
      'Category Banner Photo (16:9)',
      'media',
      'Optional editorial banner replacement slot.'
    ),
    buildAccessibleImageField(
      'cardImage',
      'Category Card Photo (4:3)',
      'media',
      'Category tile thumbnail.'
    ),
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
      needsContentReview: 'needsContentReview',
      needsPhoto: 'needsPhoto',
      media: 'cardImage',
    },
    prepare({ title, language, needsContentReview, needsPhoto, media }) {
      const subtitle = [
        (language || 'en').toUpperCase(),
        needsContentReview ? 'REVIEW' : null,
        needsPhoto ? 'NEEDS PHOTO' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      return {
        title: title || 'Untitled Category',
        subtitle,
        media,
      }
    },
  },
})
