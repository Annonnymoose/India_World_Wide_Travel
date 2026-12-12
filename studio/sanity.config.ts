import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { visionTool } from '@sanity/vision'
import { documentInternationalization } from '@sanity/document-internationalization'
import { schemaTypes, TRANSLATABLE_SCHEMA_TYPES } from './src/schemaTypes'
import { structure } from './src/deskStructure'

const projectId = process.env.SANITY_STUDIO_PROJECT_ID || 'your-sanity-project-id'
const dataset = process.env.SANITY_STUDIO_DATASET || 'production'

export default defineConfig({
  name: 'india-world-wide-travel',
  title: 'India World Wide Travel CMS',
  projectId,
  dataset,

  plugins: [
    structureTool({
      structure,
    }),
    documentInternationalization({
      supportedLanguages: [
        { id: 'en', title: 'English' },
        { id: 'es', title: 'Español' },
      ],
      schemaTypes: [...TRANSLATABLE_SCHEMA_TYPES],
    }),
    visionTool(),
  ],

  schema: {
    types: schemaTypes,
  },
})
