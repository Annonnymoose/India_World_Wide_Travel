import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import crypto from 'node:crypto'
import { uuid } from '@sanity/uuid'
import pLimit from 'p-limit'
import {
  CONTACT_DEFAULTS,
  IMAGE_VALIDATION_CONCURRENCY,
  LEGACY_REDIRECT_DEFAULTS,
  OUTPUT_DIR,
  STATIC_ROUTE_PAIRS,
} from './config.js'
import { flushImageCache, normalizeAbsoluteUrl, normalizePathname, validateImageUrl } from './http.js'
import { closePortableTextDom, htmlToPortableText, plainTextToPortableText } from './portableText.js'
import type {
  ImageAuditSummary,
  ImageValidationResult,
  Locale,
  RawCustomizedTourOptions,
  RawFaqItem,
  RawVehicleCard,
  RouteMapEntry,
  ScrapedPage,
  TemplateKind,
} from './types.js'

function deterministicId(type: string, lang: Locale, rawKey: string): string {
  const safeSlug = rawKey
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52)
  const hash = crypto.createHash('sha1').update(`${type}:${lang}:${rawKey}`).digest('hex').slice(0, 8)
  return `iwwt-${type}-${lang}-${safeSlug || 'item'}-${hash}`
}

function slugFromPath(rawPath: string): string {
  const clean = rawPath.split('?')[0].replace(/\/+$/, '')
  const parts = clean.split('/').filter(Boolean)
  return parts[parts.length - 1] || 'home'
}

function normalizeQuestion(q: string): string {
  return q
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[?.!¡¿:]+$/g, '')
    .trim()
}

function parseDuration(label: string | undefined): { nights?: number; days?: number } {
  if (!label) return {}
  const nightsMatch = label.match(/(\d+)\s*(?:nights?|noches?)/i)
  const daysMatch = label.match(/(\d+)\s*(?:days?|d[ií]as?)/i)
  if (/same\s*day|mismo\s*d[ií]a/i.test(label)) {
    return { nights: 0, days: 1 }
  }
  return {
    nights: nightsMatch ? Number(nightsMatch[1]) : undefined,
    days: daysMatch ? Number(daysMatch[1]) : undefined,
  }
}

function inferTourThemes(slug: string, title: string): string[] {
  const text = `${slug} ${title}`.toLowerCase()
  const themes: string[] = []
  if (/family|famil|multi-gen/.test(text)) themes.push('family')
  if (/honeymoon|luna-de-miel|romantic|couple|pareja/.test(text)) themes.push('honeymoon')
  if (/luxury|lujo|palace|oberoi|taj-leela|heritage|royal|realeza/.test(text)) themes.push('luxury', 'heritage')
  if (/wildlife|tiger|safari|leopard|national-park|ranthambore/.test(text)) themes.push('wildlife')
  if (/spiritual|yoga|meditation|ayurveda|wellness|ganga|varanasi|rishikesh|temple/.test(text)) themes.push('spiritual')
  if (/same-day|mismo-dia|2-days/.test(text)) themes.push('same-day')
  if (/festival|diwali|holi/.test(text)) themes.push('festival')
  if (themes.length === 0) themes.push('heritage')
  return Array.from(new Set(themes))
}

function inferGuideType(slug: string): 'destination' | 'fleet' | 'planning' | 'country' {
  const s = slug.toLowerCase()
  if (/urbania|tempo-traveller|innova|car|driver|chauffeur|coach|minibus|van|suv|airport-transfer/.test(s)) {
    return 'fleet'
  }
  if (/from-usa|from-australia|from-singapore|from-mexico|from-france|from-italy|from-japan|from-netherlands|from-switzerland|from-south-korea|from-peru|from-argentina|french-tourists|german-tourists|spanish-tourists|italian-tourists|scandinavian/.test(s)) {
    return 'country'
  }
  if (/varanasi|udaipur|jodhpur|jaipur|kashmir|kerala|coorg|manali|uttarakhand|maharashtra|rishikesh|gujarat|prayagraj|south-india|stepwell|taj-mahal/.test(s)) {
    return 'destination'
  }
  return 'planning'
}

function mapFaqCategory(heading: string): string {
  const h = heading.toLowerCase()
  if (/getting to|llegar/.test(h)) return 'getting-to-india'
  if (/while visiting|durante|visita/.test(h)) return 'visiting-india'
  if (/hotel/.test(h)) return 'hotels'
  if (/pack|equipaje/.test(h)) return 'packing'
  if (/tech|phone|internet|power|tecnolog/.test(h)) return 'tech'
  if (/money|tip|gift|dinero|propina/.test(h)) return 'money'
  return 'booking'
}

function mapStaticVariant(slug: string): string {
  const s = slug.toLowerCase()
  if (/about|sobre/.test(s)) return 'about'
  if (/safety|seguridad|confidence/.test(s)) return 'safety'
  if (/visa|insurance|seguro/.test(s)) return 'visa'
  if (/custom|personalizado/.test(s)) return 'customize'
  if (/contact/.test(s)) return 'contact'
  return 'legal'
}

function safeIsoDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const cleaned = raw.replace(/(\d+)(st|nd|rd|th)\b/gi, '$1').trim()
  const parsed = new Date(cleaned)
  if (Number.isNaN(parsed.getTime())) return undefined
  return parsed.toISOString()
}

async function writeNdjsonLine(stream: fs.WriteStream, doc: unknown): Promise<void> {
  const line = JSON.stringify(doc) + '\n'
  if (!stream.write(line)) {
    await new Promise<void>((resolve) => stream.once('drain', resolve))
  }
}

async function forEachScrapedPage(
  scrapedNdjsonPath: string,
  onPage: (page: ScrapedPage) => Promise<void> | void
): Promise<void> {
  const fileStream = fs.createReadStream(scrapedNdjsonPath, { encoding: 'utf-8' })
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity })
  try {
    for await (const line of rl) {
      const trimmed = line.trim()
      if (!trimmed) continue
      await onPage(JSON.parse(trimmed) as ScrapedPage)
    }
  } finally {
    rl.close()
    fileStream.destroy()
  }
}

export async function transformScrapedToNdjson(
  scrapedNdjsonPath: string = path.join(OUTPUT_DIR, 'scraped-raw.ndjson')
): Promise<{
  ndjsonCount: number
  routeMap: RouteMapEntry[]
  imageAudit: ImageAuditSummary
}> {
  if (!fs.existsSync(scrapedNdjsonPath)) {
    throw new Error(`Scraped NDJSON file not found: ${scrapedNdjsonPath}`)
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true })

  // =========================================================================
  // PASS 1: Stream scraped-raw.ndjson for lightweight indexes & image URLs
  // =========================================================================
  const tourMetaByPath = new Map<
    string,
    { imageUrl?: string; imageAlt?: string; durationLabel?: string; categoryPath: string }
  >()
  const tourCategoriesByTourPath = new Map<string, Set<string>>()
  const guideCardImgByPath = new Map<string, { imageUrl?: string; imageAlt?: string }>()
  const categoryHubImages = new Map<string, { imageUrl?: string; imageAlt?: string; tagline?: string }>()
  const featuredTourPaths = new Set<string>()
  const imageUrlUsage = new Map<string, Set<string>>()
  const pairedEnPathByEsPath = new Map<string, string>()

  const routePages: Array<{
    path: string
    url: string
    locale: Locale
    template: TemplateKind
    hreflang: Record<string, string>
  }> = []
  const customTourOptionsByLang = new Map<Locale, RawCustomizedTourOptions>()
  const vehiclesByLang = new Map<Locale, RawVehicleCard[]>()

  const registerImageCandidate = (rawUrl: string | undefined, usedOn: string) => {
    if (!rawUrl) return
    const abs = normalizeAbsoluteUrl(rawUrl)
    if (!abs) return
    if (!imageUrlUsage.has(abs)) imageUrlUsage.set(abs, new Set())
    imageUrlUsage.get(abs)!.add(usedOn)
  }

  await forEachScrapedPage(scrapedNdjsonPath, (page) => {
    if (page.status !== 200) return

    routePages.push({
      path: page.path,
      url: page.url,
      locale: page.locale,
      template: page.template,
      hreflang: page.hreflang,
    })

    if (page.locale === 'es' && page.hreflang['en']) {
      pairedEnPathByEsPath.set(page.path, normalizePathname(page.hreflang['en']))
    } else if (page.locale === 'en' && page.hreflang['es']) {
      pairedEnPathByEsPath.set(normalizePathname(page.hreflang['es']), page.path)
    }

    if (page.template === 'home' && page.featuredTourPaths) {
      page.featuredTourPaths.forEach((p) => featuredTourPaths.add(p))
    }

    if (page.template === 'customizedTour' && page.customizedTourOptions) {
      customTourOptionsByLang.set(page.locale, page.customizedTourOptions)
    }

    if (page.template === 'carAndDriver') {
      vehiclesByLang.set(page.locale, page.vehicles)
      page.vehicles.forEach((v) => registerImageCandidate(v.imageUrl, page.path))
    }

    if (page.template === 'categoryHub') {
      for (const card of page.tourCardMeta) {
        categoryHubImages.set(normalizePathname(card.url), {
          imageUrl: card.imageUrl,
          imageAlt: card.imageAlt,
          tagline: card.routeText,
        })
        registerImageCandidate(card.imageUrl, page.path)
      }
    }

    if (page.template === 'categoryArchive') {
      for (const card of page.tourCardMeta) {
        const cardPath = normalizePathname(card.url)
        tourMetaByPath.set(cardPath, {
          imageUrl: card.imageUrl,
          imageAlt: card.imageAlt,
          durationLabel: card.durationLabel,
          categoryPath: page.path,
        })
        if (!tourCategoriesByTourPath.has(cardPath)) {
          tourCategoriesByTourPath.set(cardPath, new Set())
        }
        tourCategoriesByTourPath.get(cardPath)!.add(page.path)
      }
    }

    if (page.template === 'blogHub') {
      for (const card of page.tourCardMeta) {
        const cardPath = normalizePathname(card.url)
        guideCardImgByPath.set(cardPath, {
          imageUrl: card.imageUrl,
          imageAlt: card.imageAlt,
        })
      }
    }

    if (page.template === 'tourPackage') {
      registerImageCandidate(page.heroImageUrl, page.path)
      registerImageCandidate(tourMetaByPath.get(page.path)?.imageUrl, page.path)
    }

    if (page.template === 'guidePost') {
      registerImageCandidate(page.heroImageUrl || guideCardImgByPath.get(page.path)?.imageUrl, page.path)
    }

    if (page.template === 'photoGallery') {
      page.galleryItems.forEach((g) => registerImageCandidate(g.imageUrl, page.path))
    }
  })

  // Second lightweight scan for archive/blog card images discovered after package/guide in stream order
  await forEachScrapedPage(scrapedNdjsonPath, (page) => {
    if (page.status !== 200) return
    if (page.template === 'tourPackage') {
      registerImageCandidate(tourMetaByPath.get(page.path)?.imageUrl, page.path)
    } else if (page.template === 'guidePost') {
      registerImageCandidate(guideCardImgByPath.get(page.path)?.imageUrl, page.path)
    }
  })

  // =========================================================================
  // IMAGE VALIDATION (HEAD-first, GET fallback only on 405/403, body.cancel())
  // =========================================================================
  const imgLimit = pLimit(IMAGE_VALIDATION_CONCURRENCY)
  const imageResults = new Map<string, ImageValidationResult>()
  const uniqueUrls = Array.from(imageUrlUsage.keys())
  console.log(`[transform] Validating ${uniqueUrls.length} unique existing image URLs (concurrency=${IMAGE_VALIDATION_CONCURRENCY})...`)

  let validatedCount = 0
  await Promise.all(
    uniqueUrls.map((u) =>
      imgLimit(async () => {
        const res = await validateImageUrl(u)
        imageResults.set(u, res)
        validatedCount++
        if (validatedCount % 50 === 0) {
          flushImageCache()
        }
      })
    )
  )
  flushImageCache()

  const buildSanityImageRef = (
    rawUrl: string | undefined,
    alt: string | undefined
  ): { _type: 'image'; _sanityAsset: string; alt: string } | undefined => {
    if (!rawUrl) return undefined
    const abs = normalizeAbsoluteUrl(rawUrl)
    if (!abs) return undefined
    if (abs.includes('contant_images/owner.jpg') || abs.includes('images/book-bgs.jpg')) return undefined
    const check = imageResults.get(abs)
    if (!check || !check.ok) return undefined
    return {
      _type: 'image',
      _sanityAsset: `image@${abs}`,
      alt: (alt || '').trim() || 'India World Wide Travel',
    }
  }

  // =========================================================================
  // PASS 2: Stream transformed Sanity documents incrementally to migration.ndjson
  // =========================================================================
  const ndjsonOutPath = path.join(OUTPUT_DIR, 'migration.ndjson')
  const outStream = fs.createWriteStream(ndjsonOutPath, { encoding: 'utf-8' })

  let ndjsonCount = 0
  const emittedIds = new Set<string>()
  const blankNeedsPhotoDocs: ImageAuditSummary['blankNeedsPhotoDocs'] = []
  const vehicleIdByLangAndName = new Map<string, string>()
  const seenTestimonials = new Set<string>()
  const faqIdByLangAndQuestion = new Map<string, string>()
  const categoryIdByPath = new Map<string, string>()
  const enCategoryCardImageByPath = new Map<string, { _type: 'image'; _sanityAsset: string; alt: string }>()
  const pageDocIdByPath = new Map<string, { _id: string; _type: string }>()

  const emitDoc = async (doc: Record<string, unknown>) => {
    await writeNdjsonLine(outStream, doc)
    ndjsonCount++
  }

  const trackBlankPhoto = (
    _id: string,
    _type: string,
    language: Locale,
    title: string,
    missingSlots: string[]
  ) => {
    blankNeedsPhotoDocs.push({ _id, _type, language, title, missingSlots })
  }

  const partitionPageFaqs = (lang: Locale, rawFaqs: RawFaqItem[]) => {
    const globalFaqRefs: Array<{ _key: string; _type: 'reference'; _ref: string }> = []
    const inlineFaqs: Array<{
      _key: string
      _type: 'inlineFaq'
      question: string
      answer: ReturnType<typeof htmlToPortableText>
    }> = []
    const seenOnPage = new Set<string>()
    const seenGlobalRefIds = new Set<string>()

    for (const faq of rawFaqs) {
      const norm = normalizeQuestion(faq.question)
      if (!norm || seenOnPage.has(norm)) continue
      seenOnPage.add(norm)

      const globalId = faqIdByLangAndQuestion.get(`${lang}:${norm}`)
      if (globalId && emittedIds.has(globalId)) {
        if (!seenGlobalRefIds.has(globalId)) {
          seenGlobalRefIds.add(globalId)
          globalFaqRefs.push({ _key: uuid(), _type: 'reference', _ref: globalId })
        }
        continue
      }

      const answer = htmlToPortableText(faq.answerHtml)
      if (answer.length > 0 || faq.question.trim()) {
        inlineFaqs.push({
          _key: uuid(),
          _type: 'inlineFaq',
          question: faq.question.trim(),
          answer,
        })
      }
    }

    return { globalFaqRefs, inlineFaqs }
  }

  try {
    // Pass 2A: Fleet Vehicles, Testimonials, Media Gallery, and ONLY canonical /faq + /es/preguntas-frecuentes faqItem docs
    let faqSortCounter = 0
    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status !== 200) return

      if (page.template === 'carAndDriver') {
        for (let index = 0; index < page.vehicles.length; index++) {
          const v = page.vehicles[index]
          const slugVal = slugFromPath(v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
          const _id = deterministicId('fleetVehicle', page.locale, slugVal)
          if (emittedIds.has(_id)) continue
          emittedIds.add(_id)

          vehicleIdByLangAndName.set(`${page.locale}:${v.name.toLowerCase()}`, _id)
          const img = buildSanityImageRef(v.imageUrl, v.imageAlt || v.name)
          const needsPhoto = !img
          const notes: string[] = []
          if (!img) {
            notes.push(`Missing or invalid vehicle image: ${v.imageUrl || 'none'}`)
            trackBlankPhoto(_id, 'fleetVehicle', page.locale, v.name, ['image'])
          }

          const categoryTag = /sedan|camry|class|bmw/i.test(v.name)
            ? 'Sedan'
            : /suv|muv/i.test(v.name)
              ? 'SUV / MUV'
              : /vito|hiace|sprinter|urbania|mini\s*van/i.test(v.name)
                ? 'Luxury Van'
                : /mini\s*bus|coaster/i.test(v.name)
                  ? 'Mini Bus'
                  : /volvo/i.test(v.name)
                    ? 'Luxury Coach'
                    : 'SUV / MUV'

          await emitDoc({
            _id,
            _type: 'fleetVehicle',
            language: page.locale,
            name: v.name,
            slug: { _type: 'slug', current: slugVal },
            categoryTag,
            seatingCapacity: v.specs[0] || undefined,
            recommendedPax: v.specs[1] || undefined,
            features: v.specs,
            sortOrder: (index + 1) * 10,
            ...(img ? { image: img } : {}),
            legacyUrl: page.url,
            needsContentReview: false,
            needsPhoto,
            ...(notes.length > 0 ? { migrationNotes: notes.join(' | ') } : {}),
          })
        }
      }

      if (page.template === 'testimonial' || page.template === 'home') {
        for (const r of page.reviews) {
          const dedupeKey = `${page.locale}:${r.guestName.toLowerCase()}:${r.quote.slice(0, 50).toLowerCase()}`
          if (seenTestimonials.has(dedupeKey)) continue
          seenTestimonials.add(dedupeKey)

          const _id = deterministicId('testimonial', page.locale, dedupeKey)
          emittedIds.add(_id)
          await emitDoc({
            _id,
            _type: 'testimonial',
            language: page.locale,
            guestName: r.guestName,
            headline: r.headline || undefined,
            quote: r.quote,
            rating: r.rating,
            source: r.source,
            visitDate: r.visitDate || undefined,
            featured: page.template === 'home',
            legacyUrl: page.url,
            needsContentReview: false,
            needsPhoto: false,
          })
        }
      }

      if (page.template === 'photoGallery' || page.template === 'videos') {
        for (let idx = 0; idx < page.galleryItems.length; idx++) {
          const item = page.galleryItems[idx]
          if (item.mediaType === 'video' && (item.broken || !item.youtubeId)) continue
          const uniqueKey =
            item.mediaType === 'photo' ? item.imageUrl || item.title : item.youtubeId || item.title
          const _id = deterministicId('mediaGallery', page.locale, `${item.mediaType}:${uniqueKey}`)
          if (emittedIds.has(_id)) continue
          emittedIds.add(_id)

          const img =
            item.mediaType === 'photo'
              ? buildSanityImageRef(item.imageUrl, item.imageAlt || item.title)
              : undefined
          const needsPhoto = item.mediaType === 'photo' && !img
          if (needsPhoto) {
            trackBlankPhoto(_id, 'mediaGallery', page.locale, item.title, ['image'])
          }

          await emitDoc({
            _id,
            _type: 'mediaGallery',
            language: page.locale,
            mediaType: item.mediaType,
            title: item.title,
            ...(img ? { image: img } : {}),
            ...(item.youtubeId ? { youtubeId: item.youtubeId, youtubeUrl: item.youtubeUrl } : {}),
            sortOrder: (idx + 1) * 10,
            legacyUrl: page.url,
            needsContentReview: false,
            needsPhoto,
            ...(item.imageAlt === 'India World Wide Travel'
              ? { migrationNotes: 'Generic alt text migrated; enrich destination tag & alt.' }
              : {}),
          })
        }
      }

      if (page.template === 'faq') {
        for (const faq of page.faqs) {
          const norm = normalizeQuestion(faq.question)
          if (!norm) continue
          const qKey = `${page.locale}:${norm}`
          if (faqIdByLangAndQuestion.has(qKey)) continue
          const _id = deterministicId('faqItem', page.locale, norm)
          faqIdByLangAndQuestion.set(qKey, _id)
          emittedIds.add(_id)
          faqSortCounter += 10

          const answerBlocks = htmlToPortableText(faq.answerHtml)
          const needsContentReview = answerBlocks.length === 0
          await emitDoc({
            _id,
            _type: 'faqItem',
            language: page.locale,
            question: faq.question.trim(),
            answer: answerBlocks,
            category: mapFaqCategory(faq.categoryLabel),
            sortOrder: faqSortCounter,
            legacyUrl: page.url,
            needsContentReview,
            needsPhoto: false,
            ...(needsContentReview ? { migrationNotes: 'Empty FAQ answer body in scraped HTML.' } : {}),
          })
        }
      }
    })

    // Pass 2B-1: English Tour Categories first (so ES categories can inherit valid cardImages on 404s)
    let catSortOrder = 10
    const emitCategoryPage = async (page: ScrapedPage) => {
      const slug = slugFromPath(page.path)
      const _id = deterministicId('tourCategory', page.locale, slug)
      emittedIds.add(_id)
      categoryIdByPath.set(page.path, _id)
      pageDocIdByPath.set(page.path, { _id, _type: 'tourCategory' })

      const hubCard = categoryHubImages.get(page.path)
      let cardImg = buildSanityImageRef(hubCard?.imageUrl, hubCard?.imageAlt || page.h1 || page.title)
      let inheritedFromEn = false

      if (page.locale === 'en' && cardImg) {
        enCategoryCardImageByPath.set(page.path, cardImg)
      } else if (page.locale === 'es' && !cardImg) {
        const pairedEnPath = pairedEnPathByEsPath.get(page.path)
        const enCard = pairedEnPath ? enCategoryCardImageByPath.get(pairedEnPath) : undefined
        if (enCard) {
          cardImg = {
            _type: 'image',
            _sanityAsset: enCard._sanityAsset,
            alt: page.h1 || page.title,
          }
          inheritedFromEn = true
        }
      }

      const { globalFaqRefs, inlineFaqs } = partitionPageFaqs(page.locale, page.faqs)

      const missingSlots = ['heroImage']
      if (!cardImg) missingSlots.push('cardImage')
      trackBlankPhoto(_id, 'tourCategory', page.locale, page.h1 || page.title, missingSlots)

      const notes: string[] = [
        'Hero banner slot intentionally left blank (needsPhoto: true) for new editorial photography.',
      ]
      if (inheritedFromEn) {
        notes.push('Inherited valid cardImage from matched EN tourCategory pair (ES category_images URL was 404).')
      }
      if (page.untranslatedFragments.length > 0) {
        notes.push(`Untranslated ES body strings: ${page.untranslatedFragments.join(', ')}`)
      }

      const seoBlocks = htmlToPortableText(page.seoContentHtml)

      await emitDoc({
        _id,
        _type: 'tourCategory',
        language: page.locale,
        title: page.h1 || page.title,
        slug: { _type: 'slug', current: slug },
        sortOrder: catSortOrder,
        shortTagline: hubCard?.tagline || undefined,
        introBody: htmlToPortableText(page.introHtml),
        ...(seoBlocks.length > 0 ? { seoContent: seoBlocks } : {}),
        ...(globalFaqRefs.length > 0 ? { faqs: globalFaqRefs } : {}),
        ...(inlineFaqs.length > 0 ? { inlineFaqs } : {}),
        ...(cardImg ? { cardImage: cardImg } : {}),
        seo: {
          _type: 'seo',
          metaTitle: page.title || undefined,
          metaDescription: page.metaDescription || undefined,
          canonical: page.canonical || undefined,
          schemaOrgType: 'CollectionPage',
        },
        legacyUrl: page.url,
        needsContentReview: page.untranslatedFragments.length > 0,
        needsPhoto: true,
        migrationNotes: notes.join(' | '),
      })
      catSortOrder += 10
    }

    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status === 200 && page.template === 'categoryArchive' && page.locale === 'en') {
        await emitCategoryPage(page)
      }
    })
    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status === 200 && page.template === 'categoryArchive' && page.locale === 'es') {
        await emitCategoryPage(page)
      }
    })

    // Pass 2C: Tour Packages
    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status !== 200 || page.template !== 'tourPackage') return
      const slug = slugFromPath(page.path)
      const _id = deterministicId('tourPackage', page.locale, slug)
      emittedIds.add(_id)
      pageDocIdByPath.set(page.path, { _id, _type: 'tourPackage' })

      const archiveMeta = tourMetaByPath.get(page.path)
      const durationLabel = page.durationLabel || archiveMeta?.durationLabel
      const { nights, days } = parseDuration(durationLabel)

      const itineraryDays = page.itineraryDays.map((d) => {
        const blocks = htmlToPortableText(d.descriptionHtml)
        return {
          _key: uuid(),
          _type: 'itineraryDay',
          dayNumber: d.dayNumber,
          title: d.title,
          ...(blocks.length > 0 ? { description: blocks } : {}),
        }
      })

      const missingDayDescriptions = itineraryDays.filter((d) => !('description' in d)).length
      const notes: string[] = []
      let needsContentReview = false

      if (itineraryDays.length === 0) {
        needsContentReview = true
        notes.push('No itinerary days found in #section3.')
      } else if (missingDayDescriptions > 0) {
        needsContentReview = true
        notes.push(`Missing day descriptions for ${missingDayDescriptions} of ${itineraryDays.length} days.`)
      }

      const isNonGoldenTriangle = /kerala|south|ladakh|kashmir|goa|himalaya|andaman|northeast/i.test(
        `${slug} ${page.h1}`
      )
      const routeIncludesNorth = /jaipur|delhi|agra/i.test(page.routeStops.join(' '))
      const incText = page.inclusions.join(' ')
      if (isNonGoldenTriangle && !routeIncludesNorth && /jaipur|amber fort|rickshaw ride in delhi/i.test(incText)) {
        needsContentReview = true
        notes.push('Inclusions appear to reference Jaipur/Delhi/Amber Fort on a non-Rajasthan route; verify before publish.')
      }

      if (page.untranslatedFragments.length > 0) {
        needsContentReview = true
        notes.push(`Untranslated ES body fragments detected: ${page.untranslatedFragments.join(', ')}`)
      }

      const heroImg = buildSanityImageRef(page.heroImageUrl, page.h1 || page.title)
      const cardImg = buildSanityImageRef(
        archiveMeta?.imageUrl || page.heroImageUrl,
        archiveMeta?.imageAlt || page.h1 || page.title
      )

      const missingPhotoSlots: string[] = []
      if (!heroImg) missingPhotoSlots.push('heroImage')
      if (!cardImg) missingPhotoSlots.push('cardImage')
      const needsPhoto = missingPhotoSlots.length > 0
      if (needsPhoto) {
        trackBlankPhoto(_id, 'tourPackage', page.locale, page.h1 || page.title, missingPhotoSlots)
        notes.push(`Missing tour image slot(s): ${missingPhotoSlots.join(', ')}`)
      }

      const categoryRefs = Array.from(tourCategoriesByTourPath.get(page.path) || [])
        .map((catPath) => categoryIdByPath.get(catPath))
        .filter((id): id is string => Boolean(id && emittedIds.has(id)))
        .map((id) => ({ _key: uuid(), _type: 'reference', _ref: id }))

      const vehicleRefs = page.suggestedVehicleNames
        .map((vName) => vehicleIdByLangAndName.get(`${page.locale}:${vName.toLowerCase()}`))
        .filter((id): id is string => Boolean(id && emittedIds.has(id)))
        .map((id) => ({ _key: uuid(), _type: 'reference', _ref: id }))

      const { globalFaqRefs, inlineFaqs } = partitionPageFaqs(page.locale, page.faqs)

      const overviewBlocks = htmlToPortableText(page.overviewHtml)
      const summaryText =
        page.metaDescription ||
        overviewBlocks[0]?.children.map((c) => c.text).join('').slice(0, 220) ||
        undefined

      await emitDoc({
        _id,
        _type: 'tourPackage',
        language: page.locale,
        title: page.h1 || page.title,
        slug: { _type: 'slug', current: slug },
        ...(categoryRefs.length > 0 ? { categories: categoryRefs } : {}),
        ...(durationLabel ? { durationLabel } : {}),
        ...(typeof nights === 'number' ? { durationNights: nights } : {}),
        ...(typeof days === 'number' ? { durationDays: days } : {}),
        priceDisplay: page.priceDisplay || (page.locale === 'es' ? 'Bajo petición' : 'On Request'),
        routeStops: page.routeStops,
        countries: page.countries.length > 0 ? page.countries : ['India'],
        themes: inferTourThemes(slug, page.h1 || page.title),
        featuredOnHome: featuredTourPaths.has(page.path),
        ...(summaryText ? { summary: summaryText } : {}),
        overviewBody: overviewBlocks,
        highlights: page.highlights,
        itineraryDays,
        inclusions: page.inclusions,
        exclusions: page.exclusions,
        ...(vehicleRefs.length > 0 ? { suggestedVehicles: vehicleRefs } : {}),
        ...(globalFaqRefs.length > 0 ? { faqs: globalFaqRefs } : {}),
        ...(inlineFaqs.length > 0 ? { inlineFaqs } : {}),
        ...(heroImg ? { heroImage: heroImg } : {}),
        ...(cardImg ? { cardImage: cardImg } : {}),
        seo: {
          _type: 'seo',
          metaTitle: page.title || undefined,
          metaDescription: page.metaDescription || undefined,
          canonical: page.canonical || undefined,
          schemaOrgType: 'TouristTrip',
        },
        legacyUrl: page.url,
        needsContentReview,
        needsPhoto,
        ...(notes.length > 0 ? { migrationNotes: notes.join(' | ') } : {}),
      })
    })

    // Pass 2D: Guide / Blog Posts
    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status !== 200 || page.template !== 'guidePost') return
      const slug = slugFromPath(page.path)
      const _id = deterministicId('guidePost', page.locale, slug)
      emittedIds.add(_id)
      pageDocIdByPath.set(page.path, { _id, _type: 'guidePost' })

      const fallbackThumb = guideCardImgByPath.get(page.path)
      const coverImg = buildSanityImageRef(
        page.heroImageUrl || fallbackThumb?.imageUrl,
        page.cardImageAlt || fallbackThumb?.imageAlt || page.h1 || page.title
      )

      const bodyBlocks = htmlToPortableText(page.bodyHtml)
      const notes: string[] = []
      let needsContentReview = false
      let needsPhoto = false

      if (bodyBlocks.length === 0) {
        needsContentReview = true
        notes.push('Article body empty after scraping.')
      }
      if (page.untranslatedFragments.length > 0) {
        needsContentReview = true
        notes.push(`Untranslated ES body fragments detected: ${page.untranslatedFragments.join(', ')}`)
      }
      if (!coverImg) {
        needsPhoto = true
        trackBlankPhoto(_id, 'guidePost', page.locale, page.h1 || page.title, ['heroImage'])
        notes.push('Missing or broken cover image.')
      }
      if (page.brokenInlineImages.length > 0) {
        notes.push(`Removed legacy 404 inline asset(s): ${Array.from(new Set(page.brokenInlineImages)).join(', ')}`)
      }

      const { globalFaqRefs, inlineFaqs } = partitionPageFaqs(page.locale, page.faqs)
      const isoPublishedAt = safeIsoDate(page.publishedAt)

      await emitDoc({
        _id,
        _type: 'guidePost',
        language: page.locale,
        title: page.h1 || page.title,
        slug: { _type: 'slug', current: slug },
        guideType: inferGuideType(slug),
        ...(isoPublishedAt ? { publishedAt: isoPublishedAt } : {}),
        authorName: page.authorName || 'Bhagwan Soni',
        excerpt: page.excerpt || undefined,
        body: bodyBlocks,
        ...(globalFaqRefs.length > 0 ? { faqs: globalFaqRefs } : {}),
        ...(inlineFaqs.length > 0 ? { inlineFaqs } : {}),
        ...(coverImg ? { heroImage: coverImg } : {}),
        seo: {
          _type: 'seo',
          metaTitle: page.title || undefined,
          metaDescription: page.metaDescription || undefined,
          canonical: page.canonical || undefined,
          schemaOrgType: 'BlogPosting',
        },
        legacyUrl: page.url,
        needsContentReview,
        needsPhoto,
        ...(notes.length > 0 ? { migrationNotes: notes.join(' | ') } : {}),
      })
    })

    // Pass 2E: Static Pages & Site Settings
    const staticLikeTemplates = new Set(['staticPage', 'customizedTour', 'contact'])
    await forEachScrapedPage(scrapedNdjsonPath, async (page) => {
      if (page.status !== 200) return

      if (staticLikeTemplates.has(page.template)) {
        const slug = slugFromPath(page.path)
        const _id = deterministicId('staticPage', page.locale, slug)
        emittedIds.add(_id)
        pageDocIdByPath.set(page.path, { _id, _type: 'staticPage' })

        const bodyBlocks = htmlToPortableText(page.bodyHtml)
        const notes: string[] = [
          'Editorial header heroImage intentionally left blank (needsPhoto: true) for new photography.',
        ]
        let needsContentReview = false

        if (page.template === 'customizedTour' && page.customizedTourOptions) {
          notes.push(
            `Captured form fields: ${page.customizedTourOptions.formFields.map((f) => f.name).join(', ')} | Hotel options: ${page.customizedTourOptions.hotelCategories.join(', ')} | Interests: ${page.customizedTourOptions.interestOptions.join(', ')}`
          )
        }
        if (slug === 'visa-information' && page.bodyHtml?.includes('slice of Goa')) {
          needsContentReview = true
          notes.push('Legacy copy-paste reference ("slice of Goa") detected; clean up before publish.')
        }
        if (bodyBlocks.length === 0 && page.template === 'staticPage') {
          needsContentReview = true
          notes.push('Static page body empty.')
        }
        if (page.untranslatedFragments.length > 0) {
          needsContentReview = true
          notes.push(`Untranslated ES body fragments: ${page.untranslatedFragments.join(', ')}`)
        }

        trackBlankPhoto(_id, 'staticPage', page.locale, page.h1 || page.title, ['heroImage'])

        await emitDoc({
          _id,
          _type: 'staticPage',
          language: page.locale,
          title: page.h1 || page.title,
          slug: { _type: 'slug', current: slug },
          templateVariant: mapStaticVariant(slug),
          body: bodyBlocks,
          seo: {
            _type: 'seo',
            metaTitle: page.title || undefined,
            metaDescription: page.metaDescription || undefined,
            canonical: page.canonical || undefined,
            schemaOrgType: 'WebPage',
          },
          legacyUrl: page.url,
          needsContentReview,
          needsPhoto: true,
          migrationNotes: notes.join(' | '),
        })
      }

      if (page.template === 'home') {
        const lang = page.locale
        const _id = `iwwt-siteSettings-${lang}`
        emittedIds.add(_id)
        pageDocIdByPath.set(page.path, { _id, _type: 'siteSettings' })

        const customOpts = customTourOptionsByLang.get(lang)
        const vehicles = vehiclesByLang.get(lang)

        trackBlankPhoto(_id, 'siteSettings', lang, `Site Settings (${lang.toUpperCase()})`, [
          'heroMainImage',
          'heroInsetImage',
          'founderPhoto',
          'aboutSectionImage',
        ])

        await emitDoc({
          _id,
          _type: 'siteSettings',
          language: lang,
          brandName: 'India World Wide Travel',
          tagline:
            lang === 'es'
              ? 'Viajes privados con coche y chófer en India'
              : 'Private Car & Driver Tours in India',
          founderName: 'Bhagwan Soni',
          founderTitle:
            lang === 'es'
              ? 'Fundador y Planificador Personal de Viajes'
              : 'Founder & Personal Tour Planner',
          founderBio: page.founderBioHtml
            ? htmlToPortableText(page.founderBioHtml)
            : plainTextToPortableText(
                'Namaste! I am Bhagwan Soni, founder of India World Wide Travel in Jaipur.'
              ),
          phone: CONTACT_DEFAULTS.phone,
          whatsappNumber: CONTACT_DEFAULTS.whatsappNumber,
          whatsappDefaultMessage:
            lang === 'es'
              ? 'Hola Bhagwan, me gustaría planificar un viaje privado por la India.'
              : 'Namaste Bhagwan, I would like help planning a private India tour.',
          email: CONTACT_DEFAULTS.email,
          offices: page.offices || [],
          reviewLinks: page.reviewLinks || {},
          heroHeadline: page.h1 || undefined,
          heroSubheadline: page.heroSubheadline || undefined,
          trustStats: page.trustStats || [],
          homeSeoContent: htmlToPortableText(page.seoContentHtml),
          primaryNav: (page.navLinks || []).slice(0, 8).map((n) => ({ _key: uuid(), ...n })),
          footerLinks: (page.footerLinks || []).slice(0, 12).map((f) => ({ _key: uuid(), ...f })),
          customizedTourOptions: {
            hotelCategories: customOpts?.hotelCategories || [
              'Five Star Luxury',
              'Five Star',
              '3 Star',
              'Five Star Heritage',
              'Not Required',
            ],
            interestOptions: customOpts?.interestOptions || [
              'Monuments',
              'Cultural',
              'Trekking',
              'Festivals',
              'Wildlife',
              'City/Shopping',
              'Safari',
              'Other',
            ],
            vehicleOptions: vehicles?.map((v) => v.name) || [
              'SUV / MUV CARS',
              'Mini Van',
              'Mini Bus',
              'Volvo Bus',
            ],
          },
          redirects: LEGACY_REDIRECT_DEFAULTS.map((r) => ({
            _key: uuid(),
            _type: 'redirect',
            source: r.source,
            destination: r.destination,
            permanent: r.permanent,
          })),
          seo: {
            _type: 'seo',
            metaTitle: page.title || undefined,
            metaDescription: page.metaDescription || undefined,
            canonical: page.canonical || undefined,
            schemaOrgType: 'TravelAgency',
          },
          legacyUrl: page.url,
          needsContentReview: page.untranslatedFragments.length > 0,
          needsPhoto: true,
          migrationNotes:
            'Homepage heroMainImage, heroInsetImage, founderPhoto, and aboutSectionImage intentionally left blank (needsPhoto: true) for new family/couple photography uploads.',
        })
      }
    })

    // Pass 2F: EN <-> ES Route Map & translation.metadata documents
    const routeMap: RouteMapEntry[] = []
    const pairedDocKeySeen = new Set<string>()

    for (const staticPair of STATIC_ROUTE_PAIRS) {
      const enDoc = pageDocIdByPath.get(staticPair.en)
      const esDoc = pageDocIdByPath.get(staticPair.es)
      routeMap.push({
        key: staticPair.key,
        template: routePages.find((p) => p.path === staticPair.en)?.template || 'staticPage',
        enPath: staticPair.en,
        esPath: staticPair.es,
        enDocId: enDoc?._id,
        esDocId: esDoc?._id,
      })
    }

    for (const page of routePages) {
      const enHref = page.locale === 'en' ? page.url : page.hreflang['en']
      const esHref = page.locale === 'es' ? page.url : page.hreflang['es']
      const enPath = enHref ? normalizePathname(enHref) : page.locale === 'en' ? page.path : undefined
      const esPath = esHref ? normalizePathname(esHref) : page.locale === 'es' ? page.path : undefined

      const enDoc = enPath ? pageDocIdByPath.get(enPath) : undefined
      const esDoc = esPath ? pageDocIdByPath.get(esPath) : undefined

      if (enPath && esPath && !STATIC_ROUTE_PAIRS.some((s) => s.en === enPath)) {
        if (!routeMap.some((r) => r.enPath === enPath || r.esPath === esPath)) {
          routeMap.push({
            key: slugFromPath(enPath),
            template: page.template,
            enPath,
            esPath,
            enDocId: enDoc?._id,
            esDocId: esDoc?._id,
          })
        }
      }

      if (
        enDoc &&
        esDoc &&
        enDoc._type === esDoc._type &&
        emittedIds.has(enDoc._id) &&
        emittedIds.has(esDoc._id)
      ) {
        const pairKey = `${enDoc._id}::${esDoc._id}`
        if (!pairedDocKeySeen.has(pairKey)) {
          pairedDocKeySeen.add(pairKey)
          const metaId = deterministicId('translation-meta', 'en', pairKey)
          await emitDoc({
            _id: metaId,
            _type: 'translation.metadata',
            schemaTypes: [enDoc._type],
            translations: [
              {
                _key: 'en',
                language: 'en',
                value: { _type: 'reference', _ref: enDoc._id },
              },
              {
                _key: 'es',
                language: 'es',
                value: { _type: 'reference', _ref: esDoc._id },
              },
            ],
          })
        }
      }
    }

    fs.writeFileSync(path.join(OUTPUT_DIR, 'route-map-en-es.json'), JSON.stringify(routeMap, null, 2), 'utf-8')

    const brokenAssets = Array.from(imageResults.values())
      .filter((r) => !r.ok)
      .map((r) => ({
        url: r.normalizedUrl,
        status: r.status,
        contentType: r.contentType,
        error: r.error,
        usedOn: Array.from(imageUrlUsage.get(r.normalizedUrl) || []),
      }))

    const imageAudit: ImageAuditSummary = {
      totalChecked: uniqueUrls.length,
      validAssets: uniqueUrls.length - brokenAssets.length,
      brokenAssets,
      blankNeedsPhotoDocs,
    }
    fs.writeFileSync(path.join(OUTPUT_DIR, 'image-audit.json'), JSON.stringify(imageAudit, null, 2), 'utf-8')

    console.log(`[transform] Streamed ${ndjsonCount} NDJSON documents to output/migration.ndjson`)
    return { ndjsonCount, routeMap, imageAudit }
  } finally {
    closePortableTextDom()
    await new Promise<void>((resolve, reject) => {
      outStream.on('error', reject)
      outStream.end(() => resolve())
    })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('transform.ts')) {
  transformScrapedToNdjson().catch((err) => {
    console.error('[transform] Fatal error:', err)
    process.exit(1)
  })
}
