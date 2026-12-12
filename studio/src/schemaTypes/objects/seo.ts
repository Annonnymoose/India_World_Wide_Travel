import { defineField, defineType } from 'sanity'

export const seo = defineType({
  name: 'seo',
  title: 'SEO & Structured Data',
  type: 'object',
  fields: [
    defineField({
      name: 'metaTitle',
      title: 'Meta Title',
      type: 'string',
      description: 'Recommended max 60–65 characters.',
      validation: (Rule) => Rule.max(75).warning('Titles longer than 65 characters may truncate in search results.'),
    }),
    defineField({
      name: 'metaDescription',
      title: 'Meta Description',
      type: 'text',
      rows: 3,
      description: 'Recommended 120–160 characters.',
      validation: (Rule) => Rule.max(170).warning('Descriptions longer than 160 characters may truncate in search results.'),
    }),
    defineField({
      name: 'ogImage',
      title: 'OpenGraph / Social Share Image',
      type: 'image',
      options: { hotspot: true },
      fields: [
        defineField({
          name: 'alt',
          title: 'Alt Text',
          type: 'string',
        }),
      ],
    }),
    defineField({
      name: 'canonical',
      title: 'Canonical URL Override',
      type: 'url',
      description: 'Leave blank to use the default generated page URL.',
    }),
    defineField({
      name: 'schemaOrgType',
      title: 'Schema.org Page Type',
      type: 'string',
      options: {
        list: [
          { title: 'TouristTrip', value: 'TouristTrip' },
          { title: 'TravelAgency / LocalBusiness', value: 'TravelAgency' },
          { title: 'BlogPosting', value: 'BlogPosting' },
          { title: 'CollectionPage', value: 'CollectionPage' },
          { title: 'FAQPage', value: 'FAQPage' },
          { title: 'WebPage', value: 'WebPage' },
        ],
      },
    }),
    defineField({
      name: 'noIndex',
      title: 'Hide From Search Engines (noindex)',
      type: 'boolean',
      initialValue: false,
    }),
  ],
})
