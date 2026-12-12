import { defineArrayMember, defineField, defineType } from 'sanity'
import { CogIcon } from '@sanity/icons'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'
import { standardRichTextMembers } from '../objects/portableTextBlocks'

export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site Settings',
  type: 'document',
  icon: CogIcon,
  groups: [
    { name: 'brand', title: 'Brand & Founder', default: true },
    { name: 'contact', title: 'Contact & Offices' },
    { name: 'homepage', title: 'Homepage Copy & Photos' },
    { name: 'navigation', title: 'Nav, Footer & Redirects' },
    { name: 'seo', title: 'Global SEO' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'brandName',
      title: 'Brand Name',
      type: 'string',
      group: 'brand',
      initialValue: 'India World Wide Travel',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'tagline',
      title: 'Brand Tagline',
      type: 'string',
      group: 'brand',
    }),
    defineField({
      name: 'founderName',
      title: 'Founder Name',
      type: 'string',
      group: 'brand',
      initialValue: 'Bhagwan Soni',
    }),
    defineField({
      name: 'founderTitle',
      title: 'Founder Role Title',
      type: 'string',
      group: 'brand',
    }),
    defineField({
      name: 'founderBio',
      title: 'Founder Story',
      type: 'array',
      group: 'brand',
      of: standardRichTextMembers,
    }),
    buildAccessibleImageField(
      'founderPhoto',
      'Founder Portrait (1:1)',
      'brand',
      'Optional replacement portrait of Bhagwan Soni. Left blank if awaiting fresh upload.'
    ),

    // Contact & Offices
    defineField({
      name: 'phone',
      title: 'Primary Phone',
      type: 'string',
      group: 'contact',
      initialValue: '+91-9413901196',
    }),
    defineField({
      name: 'whatsappNumber',
      title: 'WhatsApp Number',
      type: 'string',
      group: 'contact',
      initialValue: '+91-9413901196',
    }),
    defineField({
      name: 'whatsappDefaultMessage',
      title: 'Default WhatsApp Greeting',
      type: 'string',
      group: 'contact',
    }),
    defineField({
      name: 'email',
      title: 'Inquiry Destination Email (Web3Forms / Gmail)',
      type: 'string',
      group: 'contact',
      initialValue: 'info@indiaworldwidetravel.com',
    }),
    defineField({
      name: 'offices',
      title: 'Office Locations (Jaipur, Delhi, Kerala)',
      type: 'array',
      group: 'contact',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({ name: 'label', title: 'Office Title', type: 'string' }),
            defineField({ name: 'address', title: 'Street Address', type: 'string' }),
            defineField({ name: 'city', title: 'City / State', type: 'string' }),
            defineField({ name: 'postalCode', title: 'Postal Code', type: 'string' }),
          ],
          preview: {
            select: { title: 'label', subtitle: 'address' },
          },
        }),
      ],
    }),
    defineField({
      name: 'reviewLinks',
      title: 'Review & Social Links',
      type: 'object',
      group: 'contact',
      fields: [
        defineField({ name: 'tripadvisorUrl', title: 'TripAdvisor URL', type: 'url' }),
        defineField({ name: 'googleUrl', title: 'Google Reviews URL', type: 'url' }),
        defineField({ name: 'trustpilotUrl', title: 'Trustpilot URL', type: 'url' }),
        defineField({ name: 'instagramUrl', title: 'Instagram URL', type: 'url' }),
        defineField({ name: 'facebookUrl', title: 'Facebook URL', type: 'url' }),
        defineField({ name: 'youtubeUrl', title: 'YouTube URL', type: 'url' }),
      ],
    }),

    // Homepage Copy & Editorial Photo Slots
    defineField({
      name: 'heroHeadline',
      title: 'Homepage Hero H1',
      type: 'string',
      group: 'homepage',
    }),
    defineField({
      name: 'heroSubheadline',
      title: 'Homepage Hero Subtitle',
      type: 'text',
      rows: 2,
      group: 'homepage',
    }),
    buildAccessibleImageField(
      'heroMainImage',
      'Homepage Hero Main Photo (16:9)',
      'homepage',
      'Optional replacement hero photo (left blank during migration for fresh family/couple photography).'
    ),
    buildAccessibleImageField(
      'heroInsetImage',
      'Homepage Hero Secondary Vignette Photo (3:4)',
      'homepage',
      'Optional inset vignette photo inspired by template 5087.'
    ),
    buildAccessibleImageField(
      'aboutSectionImage',
      'Homepage Editorial About Photo (4:3)',
      'homepage',
      'Optional editorial replacement photo for the homepage story section.'
    ),
    defineField({
      name: 'trustStats',
      title: 'Trust Stat Anchors (3 Metrics)',
      type: 'array',
      group: 'homepage',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({ name: 'value', title: 'Stat Value', type: 'string' }),
            defineField({ name: 'label', title: 'Stat Label', type: 'string' }),
          ],
        }),
      ],
    }),
    defineField({
      name: 'homeSeoContent',
      title: 'Homepage Editorial Narrative',
      type: 'array',
      group: 'homepage',
      of: standardRichTextMembers,
    }),

    // Navigation, Custom Tour Form Spec & Redirects
    defineField({
      name: 'primaryNav',
      title: 'Primary Navigation Items',
      type: 'array',
      group: 'navigation',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({ name: 'label', title: 'Label', type: 'string' }),
            defineField({ name: 'href', title: 'Path', type: 'string' }),
          ],
        }),
      ],
    }),
    defineField({
      name: 'footerLinks',
      title: 'Footer Utility Links',
      type: 'array',
      group: 'navigation',
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            defineField({ name: 'label', title: 'Label', type: 'string' }),
            defineField({ name: 'href', title: 'Path', type: 'string' }),
          ],
        }),
      ],
    }),
    defineField({
      name: 'customizedTourOptions',
      title: 'Customized Tour Planner Form Options',
      type: 'object',
      group: 'navigation',
      description: 'Migrated option sets captured from /customized-tour.',
      fields: [
        defineField({
          name: 'hotelCategories',
          title: 'Hotel Categories',
          type: 'array',
          of: [defineArrayMember({ type: 'string' })],
        }),
        defineField({
          name: 'interestOptions',
          title: 'Travel Interest Checkboxes',
          type: 'array',
          of: [defineArrayMember({ type: 'string' })],
        }),
        defineField({
          name: 'vehicleOptions',
          title: 'Vehicle Options',
          type: 'array',
          of: [defineArrayMember({ type: 'string' })],
        }),
      ],
    }),
    defineField({
      name: 'redirects',
      title: 'Cloudflare 301/302 Redirects',
      type: 'array',
      group: 'navigation',
      of: [defineArrayMember({ type: 'redirect' })],
    }),
    defineField({
      name: 'seo',
      title: 'Default Site SEO',
      type: 'seo',
      group: 'seo',
    }),
    ...editorialWorkflowFields,
  ],
  preview: {
    select: {
      brandName: 'brandName',
      language: 'language',
      needsPhoto: 'needsPhoto',
    },
    prepare({ brandName, language, needsPhoto }) {
      return {
        title: `${brandName || 'Site Settings'} (${(language || 'en').toUpperCase()})`,
        subtitle: needsPhoto ? 'NEEDS PHOTO (Hero / Editorial Slots)' : 'Configured',
      }
    },
  },
})
