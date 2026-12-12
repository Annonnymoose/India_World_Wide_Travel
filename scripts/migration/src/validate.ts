import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import {
  LEGACY_REDIRECT_DEFAULTS,
  OUTPUT_DIR,
  RESERVED_ES_SLUGS,
  RESERVED_ROOT_SLUGS,
} from './config.js'
import type { ImageAuditSummary, RouteMapEntry, ScrapedPage } from './types.js'

interface NdjsonDoc {
  _id: string
  _type: string
  language?: string
  title?: string
  name?: string
  question?: string
  brandName?: string
  slug?: { current?: string }
  needsContentReview?: boolean
  needsPhoto?: boolean
  migrationNotes?: string
  legacyUrl?: string
  [key: string]: unknown
}

function walkPortableTextKeys(val: unknown, docId: string, pathPrefix: string, errors: string[]): void {
  if (Array.isArray(val)) {
    val.forEach((item, idx) => walkPortableTextKeys(item, docId, `${pathPrefix}[${idx}]`, errors))
    return
  }
  if (!val || typeof val !== 'object') return

  const obj = val as Record<string, unknown>
  if (
    obj._type === 'block' ||
    obj._type === 'span' ||
    obj._type === 'itineraryDay' ||
    obj._type === 'inlineFaq' ||
    obj._type === 'link'
  ) {
    if (typeof obj._key !== 'string' || !obj._key.trim()) {
      errors.push(`Missing _key on ${obj._type} in ${docId} (${pathPrefix})`)
    }
  }
  for (const [k, v] of Object.entries(obj)) {
    walkPortableTextKeys(v, docId, `${pathPrefix}.${k}`, errors)
  }
}

function collectReferences(val: unknown, refs: string[]): void {
  if (Array.isArray(val)) {
    val.forEach((item) => collectReferences(item, refs))
    return
  }
  if (!val || typeof val !== 'object') return
  const obj = val as Record<string, unknown>
  if (obj._type === 'reference' && typeof obj._ref === 'string') {
    refs.push(obj._ref)
  }
  for (const v of Object.values(obj)) {
    collectReferences(v, refs)
  }
}

async function forEachNdjsonLine<T>(filePath: string, onLine: (item: T, lineNumber: number) => void): Promise<void> {
  const stream = fs.createReadStream(filePath, { encoding: 'utf-8' })
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity })
  let lineNum = 0
  try {
    for await (const line of rl) {
      lineNum++
      const trimmed = line.trim()
      if (!trimmed) continue
      onLine(JSON.parse(trimmed) as T, lineNum)
    }
  } finally {
    rl.close()
    stream.destroy()
  }
}

export async function validateMigrationOutputs(): Promise<{
  ok: boolean
  reportMarkdown: string
}> {
  const ndjsonPath = path.join(OUTPUT_DIR, 'migration.ndjson')
  const scrapedNdjsonPath = path.join(OUTPUT_DIR, 'scraped-raw.ndjson')
  const imageAuditPath = path.join(OUTPUT_DIR, 'image-audit.json')
  const routeMapPath = path.join(OUTPUT_DIR, 'route-map-en-es.json')

  if (!fs.existsSync(ndjsonPath)) {
    throw new Error('output/migration.ndjson not found. Run transform first.')
  }

  const imageAudit: ImageAuditSummary = fs.existsSync(imageAuditPath)
    ? (JSON.parse(fs.readFileSync(imageAuditPath, 'utf-8')) as ImageAuditSummary)
    : { totalChecked: 0, validAssets: 0, brokenAssets: [], blankNeedsPhotoDocs: [] }
  const routeMap: RouteMapEntry[] = fs.existsSync(routeMapPath)
    ? (JSON.parse(fs.readFileSync(routeMapPath, 'utf-8')) as RouteMapEntry[])
    : []

  const countsByType = new Map<string, { en: number; es: number; meta: number }>()
  const docIds = new Set<string>()
  const refChecks: Array<{ docId: string; refs: string[] }> = []
  const schemaErrors: string[] = []
  const slugCollisions: string[] = []
  const seenSlugs = new Set<string>()
  const reviewDocs: Array<{
    _id: string
    _type: string
    language?: string
    displayName: string
    migrationNotes?: string
  }> = []
  let totalDocs = 0
  let tourPackagesTotal = 0
  let tourPackagesWithCardImage = 0
  let tourPackagesWithGallery = 0
  let tourPackagesWithCardOrGallery = 0
  let tourPackagesWithHeroBlank = 0

  await forEachNdjsonLine<NdjsonDoc>(ndjsonPath, (doc) => {
    totalDocs++
    if (doc._type === 'tourPackage') {
      tourPackagesTotal++
      const hasCard = Boolean(doc.cardImage)
      const hasGallery = Array.isArray(doc.gallery) && doc.gallery.length > 0
      if (hasCard) tourPackagesWithCardImage++
      if (hasGallery) tourPackagesWithGallery++
      if (hasCard || hasGallery) tourPackagesWithCardOrGallery++
      if (!doc.heroImage) tourPackagesWithHeroBlank++
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(doc._id) || doc._id.length > 128) {
      schemaErrors.push(`Invalid Sanity _id format/length: ${doc._id}`)
    }
    docIds.add(doc._id)

    if (!countsByType.has(doc._type)) {
      countsByType.set(doc._type, { en: 0, es: 0, meta: 0 })
    }
    const bucket = countsByType.get(doc._type)!
    if (doc._type === 'translation.metadata') {
      bucket.meta++
    } else if (doc.language === 'es') {
      bucket.es++
    } else {
      bucket.en++
    }

    walkPortableTextKeys(doc, doc._id, '', schemaErrors)

    if (doc.needsContentReview) {
      reviewDocs.push({
        _id: doc._id,
        _type: doc._type,
        language: doc.language,
        displayName: doc.title || doc.name || doc.question || doc.brandName || 'Untitled',
        migrationNotes: doc.migrationNotes,
      })
    }

    const slugCurrent = doc.slug?.current
    if (slugCurrent) {
      const lang = doc.language || 'en'
      const slugKey = `${doc._type}:${lang}:${slugCurrent}`
      if (seenSlugs.has(slugKey)) {
        slugCollisions.push(`Duplicate slug [${slugKey}] on ${doc._id}`)
      }
      seenSlugs.add(slugKey)

      if (doc._type === 'guidePost') {
        if (lang === 'en' && RESERVED_ROOT_SLUGS.has(slugCurrent)) {
          slugCollisions.push(
            `CRITICAL ROOT COLLISION: guidePost "${slugCurrent}" collides with reserved EN Astro route /${slugCurrent}`
          )
        }
        if (lang === 'es' && RESERVED_ES_SLUGS.has(slugCurrent)) {
          slugCollisions.push(
            `CRITICAL ES COLLISION: guidePost "${slugCurrent}" collides with reserved ES Astro route /es/${slugCurrent}`
          )
        }
      }
    }

    const refs: string[] = []
    collectReferences(doc, refs)
    if (refs.length > 0) {
      refChecks.push({ docId: doc._id, refs })
    }
  })

  for (const item of refChecks) {
    for (const refId of item.refs) {
      if (!docIds.has(refId)) {
        schemaErrors.push(`Broken reference in ${item.docId}: _ref "${refId}" does not exist in migration.ndjson`)
      }
    }
  }

  const failedUrls: Array<{ url: string; status: number; error?: string }> = []
  if (fs.existsSync(scrapedNdjsonPath)) {
    await forEachNdjsonLine<ScrapedPage>(scrapedNdjsonPath, (p) => {
      if (p.status !== 200) {
        failedUrls.push({ url: p.url, status: p.status, error: p.error })
      }
    })
  }

  const redirectLines = [
    '# Cloudflare Pages 301 Redirects (Draft generated by Phase 2A validate.ts)',
    '# Exact legacy routes are preserved directly in Astro.',
    '',
    ...LEGACY_REDIRECT_DEFAULTS.map(
      (r) => `${r.source}  ${r.destination}  ${r.permanent ? '301' : '302'}  # ${r.note}`
    ),
    '/blog?page=1  /blog  301',
    '',
  ]
  fs.writeFileSync(path.join(OUTPUT_DIR, '_redirects'), redirectLines.join('\n'), 'utf-8')

  const countRows = Array.from(countsByType.entries())
    .map(([type, c]) => {
      if (type === 'translation.metadata') {
        return `| \`${type}\` | — | — | ${c.meta} |`
      }
      return `| \`${type}\` | ${c.en} | ${c.es} | ${c.en + c.es} |`
    })
    .join('\n')

  const reviewLines =
    reviewDocs.length === 0
      ? '_None_'
      : reviewDocs
          .slice(0, 120)
          .map(
            (d) =>
              `- **\`${d._id}\`** (${d._type}, \`${d.language || 'en'}\`): ${d.displayName} — _${d.migrationNotes || 'Flagged for review'}_`
          )
          .join('\n') +
        (reviewDocs.length > 120
          ? `\n- ...and ${reviewDocs.length - 120} more documents flagged \`needsContentReview: true\`.`
          : '')

  const brokenAssetLines =
    imageAudit.brokenAssets.length === 0
      ? '_None_'
      : imageAudit.brokenAssets
          .map(
            (b) =>
              `- \`${b.url}\` (HTTP \`${b.status}\`, content-type: \`${b.contentType || 'none'}\`${b.error ? ` — ${b.error}` : ''}) — used on: ${b.usedOn.slice(0, 5).join(', ')}`
          )
          .join('\n')

  const blankPhotoLines =
    imageAudit.blankNeedsPhotoDocs.length === 0
      ? '_None_'
      : imageAudit.blankNeedsPhotoDocs
          .slice(0, 60)
          .map(
            (b) =>
              `- **\`${b._id}\`** (${b._type}, \`${b.language}\`): ${b.title} — missing slots: \`${b.missingSlots.join(', ')}\``
          )
          .join('\n') +
        (imageAudit.blankNeedsPhotoDocs.length > 60
          ? `\n- ...and ${imageAudit.blankNeedsPhotoDocs.length - 60} additional documents (see \`image-audit.json\`).`
          : '')

  const collisionLines =
    slugCollisions.length === 0 && schemaErrors.length === 0
      ? '- Zero root-level `/[guide-slug]` collisions with reserved Astro routes.\n- Zero Sanity schema key or broken reference errors.'
      : [...slugCollisions, ...schemaErrors].map((e) => `- **ERROR:** ${e}`).join('\n')

  const failedUrlLines =
    failedUrls.length === 0
      ? '_None — all crawled URLs returned HTTP 200._'
      : failedUrls.map((f) => `- \`${f.url}\` -> HTTP \`${f.status}\` (${f.error || 'Non-200'})`).join('\n')

  const reportMarkdown = `# Phase 2A Migration & Validation Report

Generated: ${new Date().toISOString()}
Total NDJSON Documents: **${totalDocs}**
Mapped EN ↔ ES Route Pairs: **${routeMap.length}**

---

## 1. Document Counts Table (Strict EN / ES Parity)

| Sanity Document Type | English (\`en\`) | Spanish (\`es\`) | Total |
| :--- | :---: | :---: | :---: |
${countRows}

---

## 2. Incomplete Content Flags (\`needsContentReview: true\` — ${reviewDocs.length} Docs)

${reviewLines}

---

## 3. Image Audit Summary

- **Total Existing Image URLs Checked:** ${imageAudit.totalChecked}
- **Valid Images Ready for \`_sanityAsset\` Import:** ${imageAudit.validAssets}
- **Broken / Non-200 Image URLs Skipped:** ${imageAudit.brokenAssets.length}
- **Documents Flagged \`needsPhoto: true\` (Intentional Blank Editorial Slots or Missing Photos):** ${imageAudit.blankNeedsPhotoDocs.length}
- **Tour Package Photo Confirmation:** ${tourPackagesWithCardOrGallery} of ${tourPackagesTotal} \`tourPackage\` docs have a populated \`cardImage\` and/or \`gallery\` (${tourPackagesWithCardImage} with \`cardImage\`, ${tourPackagesWithGallery} with \`gallery\`), while \`heroImage\` was left blank on ${tourPackagesWithHeroBlank} docs per policy.

### Broken Image URLs
${brokenAssetLines}

### Blank / Missing Photo Slots (\`needsPhoto: true\`)
${blankPhotoLines}

---

## 4. Route Collisions, Schema Integrity & Cloudflare \`_redirects\`

${collisionLines}

Draft redirects written to \`scripts/migration/output/_redirects\`.

---

## 5. Failed / Non-200 Crawled URLs (${failedUrls.length})

${failedUrlLines}
`

  fs.writeFileSync(path.join(OUTPUT_DIR, 'migration-report.md'), reportMarkdown, 'utf-8')
  const ok = schemaErrors.length === 0 && slugCollisions.length === 0
  console.log(`[validate] Report written to output/migration-report.md (ok=${ok})`)
  return { ok, reportMarkdown }
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('validate.ts')) {
  validateMigrationOutputs()
    .then(({ ok }) => {
      if (!ok) process.exitCode = 1
    })
    .catch((err) => {
      console.error('[validate] Fatal error:', err)
      process.exit(1)
    })
}
