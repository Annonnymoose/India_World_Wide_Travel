import 'dotenv/config'
import { discoverUrls } from './discover.js'
import { scrapeAllPages } from './scrape.js'
import { transformScrapedToNdjson } from './transform.js'
import { validateMigrationOutputs } from './validate.js'

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith('--mode='))
  const mode = modeArg?.split('=')[1] === 'full' ? 'full' : 'sample'

  console.log(`\n=== IWWT Phase 2A Migration Pipeline (mode: ${mode}) ===\n`)

  const discovered = await discoverUrls({ mode })
  const scrapeStats = await scrapeAllPages(discovered)
  const { ndjsonCount, routeMap, imageAudit } = await transformScrapedToNdjson(
    scrapeStats.scrapedNdjsonPath
  )
  const { ok } = await validateMigrationOutputs()

  const peakMb = Math.round(process.memoryUsage().rss / (1024 * 1024))

  console.log('\n=== Summary ===')
  console.log(`Discovered URLs: ${discovered.length}`)
  console.log(
    `Scraped Pages (including wave hreflang): ${scrapeStats.totalScraped} (${scrapeStats.okCount} OK, ${scrapeStats.failedCount} failed)`
  )
  console.log(`Emitted NDJSON Documents: ${ndjsonCount}`)
  console.log(`Mapped EN <-> ES Pairs: ${routeMap.length}`)
  console.log(
    `Images Checked: ${imageAudit.totalChecked} | Valid: ${imageAudit.validAssets} | Broken: ${imageAudit.brokenAssets.length} | Blank needsPhoto docs: ${imageAudit.blankNeedsPhotoDocs.length}`
  )
  console.log(`Validation Passed: ${ok}`)
  console.log(`Process RSS Memory at Completion: ${peakMb} MB`)
  console.log('Outputs saved in scripts/migration/output/\n')

  if (!ok) {
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error('[migrate] Pipeline crashed:', err)
  process.exit(1)
})
