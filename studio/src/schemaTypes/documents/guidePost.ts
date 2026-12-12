import { defineArrayMember, defineField, defineType } from 'sanity'
import { DocumentTextIcon } from '@sanity/icons'
import { isUniqueAcrossSameLanguage } from '../../lib/slugValidation'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const guidePost = defineType({
  name: 'guidePost',
  title: 'Guide / Blog Post',
  type: 'document',
  icon: DocumentTextIcon,
  groups: [
    { name: 'content', title: 'Article Content', default: true },
    { name: 'media', title: 'Photos' },
    { name: 'seo', title: 'SEO' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'title',
      title: 'Headline',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      description: 'Root-level URL /[slug] (EN) or /es/[slug] (ES). Must not collide with static routes.',
      options: {
        source: 'title',
        maxLength: 140,
        isUnique: isUniqueAcrossSameLanguage,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'guideType',
      title: 'Guide Type',
      type: 'string',
      group: 'content',
      initialValue: 'planning',
      options: {
        list: [
          { title: 'Destination Guide', value: 'destination' },
          { title: 'Fleet & Driver Guide', value: 'fleet' },
          { title: 'Travel Planning & Tips', value: 'planning' },
          { title: 'Country Arrival Guide', value: 'country' },
        ],
      },
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published Date',
      type: 'datetime',
      group: 'content',
    }),
    defineField({
      name: 'authorName',
      title: 'Author Name',
      type: 'string',
      group: 'content',
      initialValue: 'Bhagwan Soni',
    }),
    defineField({
      name: 'excerpt',
      title: 'Summary / Excerpt',
      type: 'text',
      rows: 3,
      group: 'content',
    }),
    defineField({
      name: 'body',
      title: 'Article Body',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    defineField({
      name: 'relatedTours',
      title: 'Related Tours',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'tourPackage' }] })],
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
      title: 'Guide-Specific FAQs',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'inlineFaq' })],
    }),
    buildAccessibleImageField(
      'heroImage',
      'Featured Guide Image (16:9)',
      'media',
      'Optional if replacing placeholder/broken thumbnail.'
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
      guideType: 'guideType',
      needsContentReview: 'needsContentReview',
      needsPhoto: 'needsPhoto',
      media: 'heroImage',
    },
    prepare({ title, language, guideType, needsContentReview, needsPhoto, media }) {
      const subtitle = [
        (language || 'en').toUpperCase(),
        guideType || 'planning',
        needsContentReview ? 'REVIEW' : null,
        needsPhoto ? 'NEEDS PHOTO' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      return {
        title: title || 'Untitled Guide',
        subtitle,
        media,
      }
    },
  },
})
