import { defineArrayMember, defineField, defineType } from 'sanity'
import { RocketIcon } from '@sanity/icons'
import { isUniqueAcrossSameLanguage } from '../../lib/slugValidation'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'

export const fleetVehicle = defineType({
  name: 'fleetVehicle',
  title: 'Fleet Vehicle',
  type: 'document',
  icon: RocketIcon,
  groups: [
    { name: 'content', title: 'Vehicle Specs', default: true },
    { name: 'media', title: 'Photos' },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'name',
      title: 'Vehicle Name',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      options: {
        source: 'name',
        maxLength: 96,
        isUnique: isUniqueAcrossSameLanguage,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'categoryTag',
      title: 'Vehicle Class',
      type: 'string',
      group: 'content',
      options: {
        list: [
          { title: 'Sedan', value: 'Sedan' },
          { title: 'SUV / MUV', value: 'SUV / MUV' },
          { title: 'Luxury Van', value: 'Luxury Van' },
          { title: 'Mini Bus', value: 'Mini Bus' },
          { title: 'Luxury Coach', value: 'Luxury Coach' },
        ],
      },
    }),
    defineField({
      name: 'seatingCapacity',
      title: 'Seating Capacity',
      type: 'string',
      group: 'content',
      placeholder: 'e.g. 9 Seater',
    }),
    defineField({
      name: 'recommendedPax',
      title: 'Comfortable For (Pax)',
      type: 'string',
      group: 'content',
      placeholder: 'e.g. Comfortable for 1–8 pax',
    }),
    defineField({
      name: 'luggageCapacity',
      title: 'Luggage Capacity',
      type: 'string',
      group: 'content',
      placeholder: 'e.g. 6 large suitcases',
    }),
    defineField({
      name: 'priceRangeNote',
      title: 'Rate Note (Optional)',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'features',
      title: 'Included Amenities / Bullet Specs',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'string' })],
    }),
    defineField({
      name: 'sortOrder',
      title: 'Display Order',
      type: 'number',
      group: 'content',
      initialValue: 10,
    }),
    buildAccessibleImageField('image', 'Vehicle Photo (4:3)', 'media'),
    ...editorialWorkflowFields,
  ],
  preview: {
    select: {
      title: 'name',
      language: 'language',
      recommendedPax: 'recommendedPax',
      needsPhoto: 'needsPhoto',
      media: 'image',
    },
    prepare({ title, language, recommendedPax, needsPhoto, media }) {
      const subtitle = [
        (language || 'en').toUpperCase(),
        recommendedPax || null,
        needsPhoto ? 'NEEDS PHOTO' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      return {
        title: title || 'Unnamed Vehicle',
        subtitle,
        media,
      }
    },
  },
})
