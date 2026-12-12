import { defineField, defineType } from 'sanity'
import { ImagesIcon } from '@sanity/icons'
import { buildAccessibleImageField, editorialWorkflowFields } from '../objects/editorialFlags'

export const mediaGallery = defineType({
  name: 'mediaGallery',
  title: 'Media Gallery Item',
  type: 'document',
  icon: ImagesIcon,
  groups: [
    { name: 'content', title: 'Media Details', default: true },
    { name: 'editorial', title: 'QA & Migration' },
  ],
  fields: [
    defineField({
      name: 'mediaType',
      title: 'Media Type',
      type: 'string',
      group: 'content',
      initialValue: 'photo',
      options: {
        list: [
          { title: 'Photo', value: 'photo' },
          { title: 'YouTube Video', value: 'video' },
        ],
        layout: 'radio',
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      group: 'content',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'caption',
      title: 'Caption',
      type: 'string',
      group: 'content',
    }),
    defineField({
      name: 'locationTag',
      title: 'Destination / Tag',
      type: 'string',
      group: 'content',
      placeholder: 'e.g. Jaipur, Agra, Kerala, Guests',
    }),
    buildAccessibleImageField(
      'image',
      'Gallery Image (or Video Poster)',
      'content',
      'Optional for YouTube videos; migrated photo for Photo Gallery items.'
    ),
    defineField({
      name: 'youtubeId',
      title: 'YouTube Video ID',
      type: 'string',
      group: 'content',
      hidden: ({ document }) => document?.mediaType === 'photo',
    }),
    defineField({
      name: 'youtubeUrl',
      title: 'YouTube Embed / Watch URL',
      type: 'url',
      group: 'content',
      hidden: ({ document }) => document?.mediaType === 'photo',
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
      title: 'title',
      language: 'language',
      mediaType: 'mediaType',
      needsPhoto: 'needsPhoto',
      media: 'image',
    },
    prepare({ title, language, mediaType, needsPhoto, media }) {
      return {
        title: title || 'Media Item',
        subtitle: [
          (language || 'en').toUpperCase(),
          mediaType || 'photo',
          needsPhoto ? 'NEEDS PHOTO' : null,
        ]
          .filter(Boolean)
          .join(' · '),
        media,
      }
    },
  },
})
