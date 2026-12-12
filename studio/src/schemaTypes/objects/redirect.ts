import { defineField, defineType } from 'sanity'

export const redirect = defineType({
  name: 'redirect',
  title: '301/302 URL Redirect',
  type: 'object',
  fields: [
    defineField({
      name: 'source',
      title: 'Source Path',
      type: 'string',
      description: 'Legacy relative path starting with / (e.g. /package/old-slug).',
      validation: (Rule) =>
        Rule.required().custom((val) =>
          typeof val === 'string' && val.startsWith('/') ? true : 'Source path must start with /'
        ),
    }),
    defineField({
      name: 'destination',
      title: 'Destination Path',
      type: 'string',
      description: 'Target relative path or absolute URL.',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'permanent',
      title: 'Permanent (301)',
      type: 'boolean',
      initialValue: true,
    }),
  ],
  preview: {
    select: {
      source: 'source',
      destination: 'destination',
      permanent: 'permanent',
    },
    prepare({ source, destination, permanent }) {
      return {
        title: `${source ?? '/'} → ${destination ?? '/'}`,
        subtitle: permanent !== false ? '301 Permanent' : '302 Temporary',
      }
    },
  },
})
