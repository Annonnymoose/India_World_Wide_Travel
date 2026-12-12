import { defineArrayMember, defineField, defineType } from 'sanity'

export const itineraryDay = defineType({
  name: 'itineraryDay',
  title: 'Itinerary Day',
  type: 'object',
  fields: [
    defineField({
      name: 'dayNumber',
      title: 'Day Number',
      type: 'number',
      validation: (Rule) => Rule.required().min(1).integer(),
    }),
    defineField({
      name: 'title',
      title: 'Day Title',
      type: 'string',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'locations',
      title: 'Route / Locations Covered',
      type: 'string',
    }),
    defineField({
      name: 'description',
      title: 'Day Description',
      description: 'Optional during migration so incomplete tours import cleanly without blocking.',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'block',
          styles: [
            { title: 'Normal', value: 'normal' },
            { title: 'Subheading', value: 'h4' },
          ],
          lists: [{ title: 'Bullet', value: 'bullet' }],
          marks: {
            decorators: [
              { title: 'Strong', value: 'strong' },
              { title: 'Emphasis', value: 'em' },
            ],
          },
        }),
      ],
    }),
    defineField({
      name: 'mealsIncluded',
      title: 'Meals Included',
      type: 'string',
      placeholder: 'e.g. Breakfast & Dinner',
    }),
    defineField({
      name: 'overnightCity',
      title: 'Overnight Stay',
      type: 'string',
      placeholder: 'e.g. Jaipur',
    }),
  ],
  preview: {
    select: {
      dayNumber: 'dayNumber',
      title: 'title',
      description: 'description',
    },
    prepare({ dayNumber, title, description }) {
      const hasBody = Array.isArray(description) && description.length > 0
      return {
        title: `Day ${dayNumber ?? '?'}: ${title ?? 'Untitled'}`,
        subtitle: hasBody ? 'Description present' : 'Missing description — needs review',
      }
    },
  },
})
