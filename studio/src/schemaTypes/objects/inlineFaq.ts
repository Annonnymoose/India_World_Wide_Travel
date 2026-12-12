import { defineField, defineType } from 'sanity'
import { standardRichTextMembers } from './portableTextBlocks'

export const inlineFaq = defineType({
  name: 'inlineFaq',
  title: 'Page-Specific FAQ',
  type: 'object',
  fields: [
    defineField({
      name: 'question',
      title: 'Question',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'answer',
      title: 'Answer',
      type: 'array',
      of: standardRichTextMembers,
    }),
  ],
  preview: {
    select: {
      title: 'question',
    },
    prepare({ title }) {
      return {
        title: title || 'Untitled FAQ',
        subtitle: 'Page-specific inline FAQ',
      }
    },
  },
})
