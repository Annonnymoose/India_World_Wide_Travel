import { defineField, defineType } from 'sanity'
import { HelpCircleIcon } from '@sanity/icons'
import { editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const faqItem = defineType({
  name: 'faqItem',
  title: 'FAQ Item',
  type: 'document',
  icon: HelpCircleIcon,
  groups: [
    { name: 'content', title: 'Question & Answer', default: true },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'question',
      title: 'Question',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'answer',
      title: 'Answer',
      type: 'array',
      group: 'content',
      of: standardRichTextMembers,
    }),
    defineField({
      name: 'category',
      title: 'FAQ Category',
      type: 'string',
      group: 'content',
      initialValue: 'visiting-india',
      options: {
        list: [
          { title: 'Getting to India', value: 'getting-to-india' },
          { title: 'While Visiting India', value: 'visiting-india' },
          { title: 'Hotel Information', value: 'hotels' },
          { title: 'Packing Information', value: 'packing' },
          { title: 'Technology – Phones, Internet, Power', value: 'tech' },
          { title: 'Money, Tipping & Gifts', value: 'money' },
          { title: 'Booking & Tours', value: 'booking' },
        ],
      },
    }),
    defineField({
      name: 'sortOrder',
      title: 'Display Order',
      type: 'number',
      group: 'content',
      initialValue: 10,
    }),
    ...editorialWorkflowFields,
  ],
  preview: {
    select: {
      title: 'question',
      language: 'language',
      category: 'category',
      needsContentReview: 'needsContentReview',
    },
    prepare({ title, language, category, needsContentReview }) {
      return {
        title: title || 'Untitled FAQ',
        subtitle: [
          (language || 'en').toUpperCase(),
          category || 'visiting-india',
          needsContentReview ? 'REVIEW' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      }
    },
  },
})
