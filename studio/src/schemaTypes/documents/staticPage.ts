import { defineField, defineType } from 'sanity'
import { DocumentTextIcon } from '@sanity/icons'
import { isUniqueAcrossSameLanguage } from '../../lib/slugValidation'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const staticPage = defineType({
  name: 'staticPage',
  title: 'Static Utility / Legal Page',
  type: 'document',
  icon: DocumentTextIcon,
  groups: [
    { name: 'content', title: 'Page Content', default: true },
    { name: 'media', title: 'Photos' },
    { name: 'seo', title: 'SEO' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'title',
      title: 'Page Title (H1)',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      description: 'URL segment under /page/[slug], /es/pagina/[slug], or top-level hub slug.',
      options: {
        source: 'title',
        maxLength: 120,
        isUnique: isUniqueAcrossSameLanguage,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'templateVariant',
      title: 'Template Variant',
      type: 'string',
      group: 'content',
      initialValue: 'legal',
      options: {
        list: [
          { title: 'About Us', value: 'about' },
          { title: 'Confidence & Safety', value: 'safety' },
          { title: 'Visa & Insurance Guide', value: 'visa' },
          { title: 'Legal / Terms / Policy', value: 'legal' },
          { title: 'Customize Your Tour Planner', value: 'customize' },
          { title: 'Contact Us', value: 'contact' },
        ],
      },
    }),
    defineField({
      name: 'body',
      title: 'Page Body',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    buildAccessibleImageField(
      'heroImage',
      'Editorial Header Image (16:9)',
      'media',
      'Optional replacement editorial banner photo.'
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
      variant: 'templateVariant',
      needsContentReview: 'needsContentReview',
      needsPhoto: 'needsPhoto',
      media: 'heroImage',
    },
    prepare({ title, language, variant, needsContentReview, needsPhoto, media }) {
      return {
        title: title || 'Untitled Page',
        subtitle: [
          (language || 'en').toUpperCase(),
          variant || 'legal',
          needsContentReview ? 'REVIEW' : null,
          needsPhoto ? 'NEEDS PHOTO' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        media,
      }
    },
  },
})
