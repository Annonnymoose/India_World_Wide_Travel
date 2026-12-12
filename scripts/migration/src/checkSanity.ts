import 'dotenv/config'
import { createClient } from '@sanity/client'

async function verifySanityDataset() {
  const projectId = process.env.SANITY_PROJECT_ID || process.env.SANITY_STUDIO_PROJECT_ID
  const dataset = process.env.SANITY_DATASET || process.env.SANITY_STUDIO_DATASET || 'production'
  const token = process.env.SANITY_API_TOKEN

  if (!projectId || projectId === 'your-sanity-project-id') {
    console.error('Set SANITY_PROJECT_ID in .env before running check:sanity.')
    process.exit(1)
  }

  const client = createClient({
    projectId,
    dataset,
    apiVersion: '2024-10-01',
    token: token || undefined,
    useCdn: false,
  })

  const summary = await client.fetch<{
    enCount: Record<string, number>
    esCount: Record<string, number>
    translationPairs: number
    needsReview: number
    needsPhoto: number
  }>(`{
    "enCount": {
      "tourPackage": count(*[_type == "tourPackage" && language == "en"]),
      "tourCategory": count(*[_type == "tourCategory" && language == "en"]),
      "guidePost": count(*[_type == "guidePost" && language == "en"]),
      "fleetVehicle": count(*[_type == "fleetVehicle" && language == "en"]),
      "testimonial": count(*[_type == "testimonial" && language == "en"]),
      "faqItem": count(*[_type == "faqItem" && language == "en"]),
      "mediaGallery": count(*[_type == "mediaGallery" && language == "en"]),
      "staticPage": count(*[_type == "staticPage" && language == "en"]),
      "siteSettings": count(*[_type == "siteSettings" && language == "en"])
    },
    "esCount": {
      "tourPackage": count(*[_type == "tourPackage" && language == "es"]),
      "tourCategory": count(*[_type == "tourCategory" && language == "es"]),
      "guidePost": count(*[_type == "guidePost" && language == "es"]),
      "fleetVehicle": count(*[_type == "fleetVehicle" && language == "es"]),
      "testimonial": count(*[_type == "testimonial" && language == "es"]),
      "faqItem": count(*[_type == "faqItem" && language == "es"]),
      "mediaGallery": count(*[_type == "mediaGallery" && language == "es"]),
      "staticPage": count(*[_type == "staticPage" && language == "es"]),
      "siteSettings": count(*[_type == "siteSettings" && language == "es"])
    },
    "translationPairs": count(*[_type == "translation.metadata"]),
    "needsReview": count(*[needsContentReview == true]),
    "needsPhoto": count(*[needsPhoto == true])
  }`)

  console.log('\n=== Sanity Dataset Verification ===')
  console.log(`Project: ${projectId} | Dataset: ${dataset}`)
  console.log('English counts:', summary.enCount)
  console.log('Spanish counts:', summary.esCount)
  console.log(`translation.metadata pairs: ${summary.translationPairs}`)
  console.log(`Flagged needsContentReview: ${summary.needsReview}`)
  console.log(`Flagged needsPhoto: ${summary.needsPhoto}\n`)
}

verifySanityDataset().catch((err) => {
  console.error('[check:sanity] Failed:', err)
  process.exit(1)
})
