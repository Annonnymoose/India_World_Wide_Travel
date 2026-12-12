import fs from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'
import pLimit from 'p-limit'
import {
  BASE_URL,
  CONTACT_DEFAULTS,
  OUTPUT_DIR,
  REQUEST_CONCURRENCY,
  SCRAPE_BATCH_SIZE,
} from './config.js'
import { classifyPath } from './discover.js'
import { fetchHtmlCached, normalizeAbsoluteUrl, normalizePathname } from './http.js'
import type {
  DiscoveredUrl,
  RawCustomizedTourOptions,
  RawFaqItem,
  RawReviewCard,
  RawVehicleCard,
  ScrapedPage,
} from './types.js'

const UNTRANSLATED_ES_MARKERS = [
  /\b\d+\s+Tours\b/i,
  /\bFounder\s*-\s*India World Wide Travel\b/i,
  /Tel[eé]fono\s*\(Optional\)/i,
  /\bSUV\s*\/\s*MUV\s*CARS\b/,
  /\bLuxury Hotel\b/i,
  /text=Hi!/i,
]

function cleanText(str: string | undefined | null): string {
  return (str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function decodeCfEmailHex(hex: string): string | null {
  if (!/^[0-9a-fA-F]{4,}$/.test(hex)) return null
  const key = parseInt(hex.slice(0, 2), 16)
  let out = ''
  for (let i = 2; i < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key)
  }
  return out.includes('@') ? out : null
}

function decodeCfEmails($: cheerio.CheerioAPI): void {
  $('[data-cfemail]').each((_, el) => {
    const decoded = decodeCfEmailHex($(el).attr('data-cfemail') || '')
    if (decoded) {
      $(el).text(decoded)
    }
  })
  $('a[href*="/cdn-cgi/l/email-protection#"]').each((_, a) => {
    const href = $(a).attr('href') || ''
    const hash = href.split('#')[1] || ''
    const decoded = decodeCfEmailHex(hash)
    if (decoded) {
      $(a).attr('href', `mailto:${decoded}`)
      if ($(a).text().includes('[email') || !$(a).text().includes('@')) {
        $(a).text(decoded)
      }
    }
  })
}

function extractCssBgUrl(styleAttr: string | undefined): string | undefined {
  if (!styleAttr) return undefined
  const match = styleAttr.match(/url\(['"]?([^'")]+)['"]?\)/i)
  if (!match?.[1]) return undefined
  return normalizeAbsoluteUrl(match[1]) ?? undefined
}

function parseJsonLd($: cheerio.CheerioAPI): {
  types: string[]
  touristTrip?: Record<string, unknown>
  blogPosting?: Record<string, unknown>
} {
  const types: string[] = []
  let touristTrip: Record<string, unknown> | undefined
  let blogPosting: Record<string, unknown> | undefined

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()
    if (!raw) return
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const nodes: Array<Record<string, unknown>> = Array.isArray(parsed['@graph'])
        ? (parsed['@graph'] as Array<Record<string, unknown>>)
        : [parsed]

      for (const node of nodes) {
        const t = node['@type']
        if (typeof t === 'string') {
          types.push(t)
          if (t === 'TouristTrip') touristTrip = node
          if (t === 'BlogPosting') blogPosting = node
        } else if (Array.isArray(t)) {
          t.filter((x): x is string => typeof x === 'string').forEach((x) => types.push(x))
        }
      }
    } catch {
      // Ignore malformed JSON-LD on legacy pages
    }
  })

  return { types, touristTrip, blogPosting }
}

function extractFaqs($: cheerio.CheerioAPI): RawFaqItem[] {
  const items: RawFaqItem[] = []
  const seenQuestions = new Set<string>()

  const containerRoot = $('.faqs').length > 0 ? $('.faqs') : $('.faq-content')
  if (containerRoot.length === 0) return items

  containerRoot.each((_, section) => {
    const categoryHeading = cleanText($(section).find('h2').first().text()) || 'General'
    $(section)
      .find('.panel, .card')
      .each((__, panel) => {
        const trigger = $(panel).find('.faq-heading a, .faq-title a, [data-toggle="collapse"]').first()
        const rawQ = cleanText(trigger.text()).replace(/^Q\s*:\s*/i, '')
        if (!rawQ || seenQuestions.has(rawQ.toLowerCase())) return

        const hrefTarget = trigger.attr('href') || ''
        let bodyHtml = ''
        if (hrefTarget.startsWith('#')) {
          const idSelector = hrefTarget.slice(1)
          const targetEl = $(`[id="${idSelector}"]`)
          if (targetEl.length > 0) {
            bodyHtml = targetEl.html()?.trim() || ''
          }
        }
        if (!bodyHtml) {
          bodyHtml =
            $(panel).find('.panel-collapse, .collapse, .panel-body, .faq-body').first().html()?.trim() || ''
        }

        seenQuestions.add(rawQ.toLowerCase())
        items.push({
          categoryLabel: categoryHeading,
          question: rawQ,
          answerHtml: bodyHtml,
        })
      })
  })

  return items
}

function extractReviews($: cheerio.CheerioAPI): RawReviewCard[] {
  const reviews: RawReviewCard[] = []
  const items = $('.testimonial-slider .owl-item:not(.cloned) .reviewbox, .reviewbox')
  const seen = new Set<string>()

  items.each((_, el) => {
    if ($(el).closest('.owl-item.cloned').length > 0) return
    const guestName = cleanText($(el).find('.ti-name').text()) || 'Verified Traveler'
    const visitDate = cleanText($(el).find('.ti-date').text())
    const headline = cleanText($(el).find('.rtitle').text())
    const quote = cleanText($(el).find('.content p').text()) || cleanText($(el).find('.content').text())
    if (!quote) return

    const dedupeKey = `${guestName.toLowerCase()}|${quote.slice(0, 60).toLowerCase()}`
    if (seen.has(dedupeKey)) return
    seen.add(dedupeKey)

    const rateText = cleanText($(el).find('.rrate').text())
    const rateMatch = rateText.match(/(\d+(?:\.\d+)?)\s*\/\s*5/)
    const rating = rateMatch ? Math.min(5, Math.max(1, Number(rateMatch[1]))) : 5

    reviews.push({
      guestName,
      visitDate,
      rating,
      headline,
      quote,
      source: 'tripadvisor',
    })
  })

  return reviews
}

function extractVehicles($: cheerio.CheerioAPI): RawVehicleCard[] {
  const vehicles: RawVehicleCard[] = []
  const seen = new Set<string>()

  $('.carCat').each((_, el) => {
    const name = cleanText($(el).find('h3').first().text())
    if (!name || seen.has(name.toLowerCase())) return
    seen.add(name.toLowerCase())

    const specs = $(el)
      .find('ul li')
      .map((__, li) => cleanText($(li).text()))
      .get()
      .filter(Boolean)

    const imgEl = $(el).find('img').first()
    const rawSrc = imgEl.attr('data-src') || imgEl.attr('src') || ''
    const imageUrl = normalizeAbsoluteUrl(rawSrc) ?? undefined
    const imageAlt = cleanText(imgEl.attr('alt')) || name

    vehicles.push({ name, specs, imageUrl, imageAlt })
  })

  return vehicles
}

function extractCustomizedTourOptions($: cheerio.CheerioAPI): RawCustomizedTourOptions | undefined {
  const form = $('form#tailorid')
  if (form.length === 0) return undefined

  const hotelCategories = form
    .find('select#hotel_required option')
    .map((_, opt) => cleanText($(opt).text()))
    .get()
    .filter((v) => v && !/^select\s+/i.test(v))

  const interestOptions: string[] = []
  form.find('input.like[type="checkbox"], input[name="like[]"]').each((_, cb) => {
    const rowText = cleanText($(cb).closest('div, td, li, label, tr').text()).replace(/:$/, '').trim()
    if (rowText && !interestOptions.includes(rowText)) {
      interestOptions.push(rowText)
    }
  })

  const formFields: Array<{ name: string; type: string; label: string }> = []
  form.find('input, select, textarea').each((_, field) => {
    const name = $(field).attr('name') || $(field).attr('id') || ''
    if (!name || name === '_token') return
    const tag = $(field).prop('tagName')?.toLowerCase()
    const type = tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea' : $(field).attr('type') || 'text'
    const id = $(field).attr('id')
    const labelText = id
      ? cleanText(form.find(`label[for="${id}"]`).text())
      : cleanText($(field).closest('.form-group, div').find('label').first().text())
    formFields.push({ name, type, label: labelText || name })
  })

  return {
    hotelCategories,
    interestOptions,
    vehicleOptions: [],
    formFields,
  }
}

export function parseHtmlToScrapedPage(
  discovered: DiscoveredUrl,
  status: number,
  finalUrl: string,
  html: string,
  error?: string
): ScrapedPage {
  const basePage: ScrapedPage = {
    url: discovered.url,
    finalUrl,
    path: discovered.path,
    locale: discovered.locale,
    template: discovered.template,
    status,
    error,
    title: '',
    metaDescription: '',
    hreflang: {},
    h1: '',
    jsonLdTypes: [],
    routeStops: [],
    countries: [],
    highlights: [],
    itineraryDays: [],
    inclusions: [],
    exclusions: [],
    suggestedVehicleNames: [],
    categoryTourHrefs: [],
    tourCardMeta: [],
    faqs: [],
    vehicles: [],
    reviews: [],
    galleryItems: [],
    featuredTourPaths: [],
    untranslatedFragments: [],
    brokenInlineImages: [],
  }

  if (status !== 200 || !html) {
    return basePage
  }

  const $ = cheerio.load(html)
  decodeCfEmails($)
  const { types, touristTrip, blogPosting } = parseJsonLd($)

  basePage.title = cleanText($('title').first().text())
  basePage.metaDescription = cleanText($('meta[name="description"]').attr('content'))
  basePage.canonical = $('link[rel="canonical"]').attr('href')?.trim()
  basePage.h1 = cleanText($('h1').first().text())
  basePage.jsonLdTypes = types

  $('link[rel="alternate"][hreflang][href]').each((_, el) => {
    const lang = $(el).attr('hreflang')?.trim().toLowerCase()
    const href = $(el).attr('href')?.trim()
    if (lang && href) {
      basePage.hreflang[lang] = normalizeAbsoluteUrl(href) ?? href
    }
  })

  $('img').each((_, img) => {
    const src = $(img).attr('data-src') || $(img).attr('src') || ''
    if (src.includes('contant_images/owner.jpg') || src.includes('images/book-bgs.jpg')) {
      const abs = normalizeAbsoluteUrl(src)
      if (abs) basePage.brokenInlineImages.push(abs)
    }
  })

  if (discovered.locale === 'es') {
    const esContentClone = $('body').clone()
    esContentClone
      .find(
        'header, .header, nav, .nav, footer, .footer, .modal, #tourid, #quickid, #tailorid, #booknow, .bookyourday, form, .pck-lst, script, style, noscript'
      )
      .remove()
    if (discovered.template !== 'carAndDriver') {
      esContentClone.find('.carCat').remove()
    }
    const bodyText = cleanText(esContentClone.text())
    const imgAlts = esContentClone
      .find('img')
      .map((_, img) => cleanText($(img).attr('alt')))
      .get()
      .join(' ')
    const combined = `${bodyText} ${imgAlts}`
    for (const pattern of UNTRANSLATED_ES_MARKERS) {
      const match = combined.match(pattern)
      if (match?.[0]) {
        basePage.untranslatedFragments.push(match[0])
      }
    }
  }

  basePage.faqs = extractFaqs($)
  basePage.reviews = extractReviews($)
  basePage.vehicles = extractVehicles($)

  switch (discovered.template) {
    case 'home': {
      basePage.heroSubheadline = cleanText($('.home-slider .slider-text p').first().text())
      basePage.founderName = 'Bhagwan Soni'
      basePage.featuredTourPaths = $('.featured-tours .tourbox a[href]')
        .map((_, a) => normalizePathname($(a).attr('href') || ''))
        .get()
        .filter((p) => p.startsWith('/package/') || p.startsWith('/es/circuito/'))

      const aboutSection = $('.about-us, .about-section, section:has(img[alt*="Owner"])').first()
      if (aboutSection.length > 0) {
        basePage.founderBioHtml = aboutSection
          .find('p')
          .map((_, p) => $.html(p))
          .get()
          .join('\n')
      }
      basePage.seoContentHtml = $('.home-seocontent .description-content').html()?.trim() || undefined
      basePage.trustStats =
        discovered.locale === 'es'
          ? [
              { value: '30+', label: 'Años de experiencia' },
              { value: '200+', label: 'Reseñas 5 estrellas' },
              { value: '3', label: 'Oficinas: Jaipur · Delhi · Kerala' },
            ]
          : [
              { value: '30+', label: 'Years Experience' },
              { value: '200+', label: '5-Star TripAdvisor & Google Reviews' },
              { value: '3', label: 'Offices: Jaipur · Delhi · Kerala' },
            ]
      basePage.offices = [
        {
          label: discovered.locale === 'es' ? 'Oficina Central — Jaipur' : 'Head Office — Jaipur',
          address: CONTACT_DEFAULTS.jaipurAddress,
          city: 'Jaipur, Rajasthan',
          postalCode: '302020',
        },
        {
          label: discovered.locale === 'es' ? 'Oficina — Nueva Delhi' : 'Delhi Office',
          address: CONTACT_DEFAULTS.delhiAddress,
          city: 'New Delhi',
          postalCode: '110065',
        },
        {
          label: discovered.locale === 'es' ? 'Oficina — Kerala' : 'Kerala Office',
          address: CONTACT_DEFAULTS.keralaAddress,
          city: 'Alappuzha, Kerala',
          postalCode: '688527',
        },
      ]
      basePage.reviewLinks = {
        tripadvisorUrl:
          'https://www.tripadvisor.in/Attraction_Review-g304555-d10189355-Reviews-India_World_Wide_Travel-Jaipur_Jaipur_District_Rajasthan.html',
        googleUrl: 'https://g.co/kgs/ag7GKWQ',
        trustpilotUrl: 'https://www.trustpilot.com/review/indiaworldwidetravel.com',
        instagramUrl: $('header a[href*="instagram.com"]').attr('href') || '',
        facebookUrl: $('header a[href*="facebook.com"]').attr('href') || '',
        youtubeUrl: $('header a[href*="youtube.com"]').attr('href') || '',
      }
      basePage.navLinks = $('header .main-menu a[href], header ul.nav a[href]')
        .map((_, a) => ({
          label: cleanText($(a).text()),
          href: normalizePathname($(a).attr('href') || '/'),
        }))
        .get()
        .filter((x) => x.label && !x.href.startsWith('#'))
      basePage.footerLinks = $('footer a[href]')
        .map((_, a) => ({
          label: cleanText($(a).text()),
          href: normalizePathname($(a).attr('href') || '/'),
        }))
        .get()
        .filter((x) => x.label && !x.href.startsWith('#'))
      break
    }

    case 'categoryHub': {
      const hubClone = $('.cmsPage .container').first().clone()
      hubClone.find('h1').first().remove()
      basePage.introHtml = hubClone.html()?.trim() || undefined
      $('.card1').each((_, card) => {
        const title = cleanText($(card).find('.title h3').text())
        const viewAllHref = $(card).find('a.link').attr('href') || $(card).find('.title a').attr('href') || ''
        const imgEl = $(card).find('img.img-fullwidth').first()
        const rawSrc = imgEl.attr('data-src') || imgEl.attr('src') || ''
        const imgAbs = normalizeAbsoluteUrl(rawSrc) ?? undefined
        if (viewAllHref) {
          basePage.tourCardMeta.push({
            url: normalizeAbsoluteUrl(viewAllHref) || viewAllHref,
            title,
            imageUrl: imgAbs,
            imageAlt: cleanText(imgEl.attr('alt')) || title,
            routeText: cleanText($(card).find('.prex p').first().text()),
          })
        }
      })
      break
    }

    case 'categoryArchive': {
      const catClone = $('.cmsPage .container').first().clone()
      catClone.find('h1').first().remove()
      basePage.introHtml = catClone.html()?.trim() || undefined
      basePage.seoContentHtml = $('.home-seocontent .description-content').html()?.trim() || undefined
      $('section.trpage .tRbox, .tRbox').each((_, box) => {
        const linkEl = $(box).find('.tRpdesc .box .pull-left a').first()
        const href = linkEl.attr('href')
        if (!href) return
        const tourUrl = normalizeAbsoluteUrl(href) || href
        basePage.categoryTourHrefs.push(tourUrl)

        const imgEl = $(box).find('.col-md-3 img.img-fullwidth, img').first()
        const rawImg = imgEl.attr('data-src') || imgEl.attr('src') || ''
        basePage.tourCardMeta.push({
          url: tourUrl,
          title: cleanText(linkEl.find('h3').text()) || cleanText(linkEl.text()),
          durationLabel: cleanText($(box).find('span.duration').text()) || undefined,
          imageUrl: normalizeAbsoluteUrl(rawImg) ?? undefined,
          imageAlt: cleanText(imgEl.attr('alt')) || undefined,
          routeText: cleanText($(box).find('.pck-route p').text()) || undefined,
        })
      })
      break
    }

    case 'tourPackage': {
      basePage.heroImageUrl =
        extractCssBgUrl($('div.profile01-banner, div.profile-banner, section.tour-banner').first().attr('style'))

      $('.tour-overview .tobox').each((_, box) => {
        const label = cleanText($(box).find('h2').text()).toLowerCase()
        const value = cleanText($(box).find('p').text())
        if (!value) return
        if (label.includes('duration') || label.includes('duración')) {
          basePage.durationLabel = value
        } else if (label.includes('price') || label.includes('precio')) {
          basePage.priceDisplay = value
        } else if (label.includes('route') || label.includes('ruta')) {
          basePage.routeStops = value
            .split(/\s*[–—-]\s*|\s*->\s*/)
            .map((s) => s.trim())
            .filter(Boolean)
        } else if (label.includes('countr') || label.includes('país')) {
          basePage.countries = value
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
        }
      })

      if (basePage.routeStops.length === 0 && touristTrip?.itinerary) {
        const itineraryObj = touristTrip.itinerary as {
          itemListElement?: Array<{ item?: { name?: string } }>
        }
        if (Array.isArray(itineraryObj.itemListElement)) {
          basePage.routeStops = itineraryObj.itemListElement
            .map((li) => li.item?.name?.trim())
            .filter((n): n is string => Boolean(n))
        }
      }

      const sec1 = $('#section1').clone()
      sec1.find('h3').first().remove()
      basePage.overviewHtml = sec1.html()?.trim() || undefined

      basePage.highlights = $('#section2 li')
        .map((_, li) => cleanText($(li).text()))
        .get()
        .filter(Boolean)

      $('#section3 .panel.panel-default, #section3 .panel').each((idx, panel) => {
        const anchor = $(panel).find('.faq-title a, .faq-heading a').first()
        if (anchor.length === 0) return

        const spanText = cleanText(anchor.find('span').first().text())
        const dayNumMatch = spanText.match(/(\d+)/)
        const dayNumber = dayNumMatch ? Number(dayNumMatch[1]) : idx + 1

        const anchorClone = anchor.clone()
        anchorClone.find('span').remove()
        const dayTitle = cleanText(anchorClone.text()) || `Day ${dayNumber}`

        const targetHref = anchor.attr('href') || ''
        let descriptionHtml = ''
        if (targetHref.startsWith('#')) {
          const targetEl = $(`[id="${targetHref.slice(1)}"]`)
          if (targetEl.length > 0) {
            descriptionHtml = targetEl.html()?.trim() || ''
          }
        }
        if (!descriptionHtml) {
          descriptionHtml =
            $(panel).find('.panel-collapse, .collapse, .panel-body, .faq-body').first().html()?.trim() || ''
        }

        basePage.itineraryDays.push({
          dayNumber,
          title: dayTitle,
          descriptionHtml,
        })
      })

      basePage.inclusions = $('#section4 ul li')
        .map((_, li) => cleanText($(li).text()))
        .get()
        .filter(Boolean)
      basePage.exclusions = $('#section5 ul li')
        .map((_, li) => cleanText($(li).text()))
        .get()
        .filter(Boolean)

      basePage.suggestedVehicleNames = $('.carCat h3')
        .map((_, h3) => cleanText($(h3).text()))
        .get()
        .filter(Boolean)
      break
    }

    case 'guidePost': {
      const detail = $('div.blog-detail').first()
      if (detail.length > 0) {
        const clone = detail.clone()
        const coverImg = clone
          .find('img')
          .filter((_, img) => {
            const src = $(img).attr('data-src') || $(img).attr('src') || ''
            return Boolean(src) && !src.includes('owner.jpg') && !src.includes('owner-of-india')
          })
          .first()
        const rawCover = coverImg.attr('data-src') || coverImg.attr('src') || ''
        basePage.heroImageUrl = normalizeAbsoluteUrl(rawCover) ?? undefined
        basePage.cardImageAlt = cleanText(coverImg.attr('alt')) || basePage.h1 || basePage.title

        const metaText = cleanText(clone.find('.iwwt-blog-meta').text())
        if (metaText) {
          const dateMatch = metaText.match(/\b\d{1,2}\s+[A-Za-z]+\s+\d{4}\b|\b\d{4}-\d{2}-\d{2}\b/)
          if (dateMatch?.[0]) basePage.publishedAt = dateMatch[0]
        }

        clone.find('h1').first().remove()
        clone.find('.iwwt-blog-meta, .ctaBlog, .author-box, .blog-author').remove()
        coverImg.remove()

        basePage.bodyHtml = clone.html()?.trim() || undefined
        basePage.excerpt = cleanText(clone.find('p').first().text()).slice(0, 220)
      }

      if (!basePage.publishedAt && typeof blogPosting?.datePublished === 'string') {
        basePage.publishedAt = blogPosting.datePublished
      }
      basePage.authorName = 'Bhagwan Soni'
      break
    }

    case 'blogHub': {
      $('.tourtxt > .content').each((_, card) => {
        const a = $(card).find('h2 a').first()
        const href = a.attr('href')
        if (!href) return
        const imgEl = $(card).find('img').first()
        const rawImg = imgEl.attr('data-src') || imgEl.attr('src') || ''
        basePage.tourCardMeta.push({
          url: normalizeAbsoluteUrl(href) || href,
          title: cleanText(a.text()),
          imageUrl: normalizeAbsoluteUrl(rawImg) ?? undefined,
          imageAlt: cleanText(imgEl.attr('alt')) || undefined,
        })
      })
      break
    }

    case 'photoGallery': {
      $('.single-event .head.overlay, a[data-fancybox]').each((idx, el) => {
        const container = $(el).hasClass('overlay') ? $(el) : $(el).closest('.overlay')
        const anchor = container.length > 0 ? container.find('a[data-fancybox]').first() : $(el)
        const img = container.length > 0 ? container.find('img').first() : $(el).find('img').first()
        const fullHref = anchor.attr('href') || img.attr('data-src') || img.attr('src') || ''
        const absUrl = normalizeAbsoluteUrl(fullHref)
        if (!absUrl) return

        const fileLabel = path.basename(new URL(absUrl).pathname, path.extname(absUrl))
        const alt = cleanText(img.attr('alt')) || `India Travel Moment ${idx + 1}`
        basePage.galleryItems.push({
          mediaType: 'photo',
          title: alt !== 'India World Wide Travel' ? alt : `India World Wide Travel (${fileLabel})`,
          imageUrl: absUrl,
          imageAlt: alt,
        })
      })
      break
    }

    case 'videos': {
      $('.embed-responsive iframe.embed-responsive-item, iframe').each((idx, el) => {
        const src = ($(el).attr('src') || $(el).attr('data-src') || '').trim()
        if (!src) {
          basePage.galleryItems.push({
            mediaType: 'video',
            title: `Broken Empty Video Embed #${idx + 1}`,
            broken: true,
          })
          return
        }
        const ytMatch = src.match(/(?:youtube\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{6,})/)
        if (!ytMatch?.[1]) return
        const ytId = ytMatch[1]
        basePage.galleryItems.push({
          mediaType: 'video',
          title: cleanText($(el).attr('title')) || `Travel Review Video (${ytId})`,
          youtubeId: ytId,
          youtubeUrl: `https://www.youtube.com/watch?v=${ytId}`,
        })
      })
      break
    }

    case 'customizedTour': {
      basePage.customizedTourOptions = extractCustomizedTourOptions($)
      basePage.bodyHtml = $('.inner > .container').first().html()?.trim() || undefined
      break
    }

    case 'contact': {
      basePage.bodyHtml = $('.inner > .container').first().html()?.trim() || undefined
      break
    }

    case 'staticPage': {
      let contentEl = $('.cmsPage > .container').first().clone()
      if (!cleanText(contentEl.text())) {
        // Fallback for pages like /page/about-us and /es/pagina/sobre-nosotros that render outside .cmsPage
        const clonedBody = $('body').clone()
        clonedBody
          .find(
            'header, .header, footer, .footer, .section-reviews, .modal, #booknow, script, style, .profile-banner, .profile01-banner'
          )
          .remove()
        const sectionContainer = clonedBody.find('section .container, .inner > .container').first()
        contentEl = cleanText(sectionContainer.text()) ? sectionContainer : clonedBody
      }
      contentEl.find('h1').first().remove()
      basePage.bodyHtml = contentEl.html()?.trim() || undefined
      break
    }

    default:
      break
  }

  return basePage
}

async function writeLine(stream: fs.WriteStream, data: unknown): Promise<void> {
  const line = JSON.stringify(data) + '\n'
  if (!stream.write(line)) {
    await new Promise<void>((resolve) => stream.once('drain', resolve))
  }
}

export async function scrapeAllPages(discoveredList: DiscoveredUrl[]): Promise<{
  totalScraped: number
  okCount: number
  failedCount: number
  scrapedNdjsonPath: string
}> {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  const scrapedNdjsonPath = path.join(OUTPUT_DIR, 'scraped-raw.ndjson')
  const legacyJsonPath = path.join(OUTPUT_DIR, 'scraped-raw.json')
  if (fs.existsSync(legacyJsonPath)) {
    fs.unlinkSync(legacyJsonPath)
  }

  const outStream = fs.createWriteStream(scrapedNdjsonPath, { encoding: 'utf-8' })
  const limit = pLimit(REQUEST_CONCURRENCY)

  const queue: DiscoveredUrl[] = [...discoveredList]
  const visitedPaths = new Set<string>(queue.map((d) => d.path))

  let totalScraped = 0
  let okCount = 0
  let failedCount = 0
  let wave = 1

  try {
    while (queue.length > 0) {
      const waveItems = queue.splice(0, queue.length)
      console.log(`[scrape] Wave ${wave}: streaming ${waveItems.length} pages in batches of ${SCRAPE_BATCH_SIZE}...`)

      for (let i = 0; i < waveItems.length; i += SCRAPE_BATCH_SIZE) {
        const chunk = waveItems.slice(i, i + SCRAPE_BATCH_SIZE)

        const parsedChunk = await Promise.all(
          chunk.map((item) =>
            limit(async () => {
              const res = await fetchHtmlCached(item.url)
              const parsed = parseHtmlToScrapedPage(item, res.status, res.finalUrl, res.html, res.error)
              // res.html goes out of scope immediately after parse
              return parsed
            })
          )
        )

        for (const parsed of parsedChunk) {
          totalScraped++
          if (parsed.status === 200) okCount++
          else failedCount++

          for (const altHref of Object.values(parsed.hreflang)) {
            const altAbs = normalizeAbsoluteUrl(altHref)
            if (!altAbs || !altAbs.startsWith(BASE_URL)) continue
            const altPath = normalizePathname(altAbs)
            if (!visitedPaths.has(altPath)) {
              visitedPaths.add(altPath)
              const { locale, template } = classifyPath(altPath)
              queue.push({
                url: altAbs,
                path: altPath,
                locale,
                template,
                source: 'hreflang',
                pairedUrl: parsed.url,
              })
            }
          }

          await writeLine(outStream, parsed)
        }
      }

      wave++
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      outStream.on('error', reject)
      outStream.end(() => resolve())
    })
  }

  console.log(`[scrape] Completed streaming ${totalScraped} pages (${okCount} OK, ${failedCount} failed) to scraped-raw.ndjson.`)
  return { totalScraped, okCount, failedCount, scrapedNdjsonPath }
}

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('scrape.ts')) {
  const discoveredPath = path.join(OUTPUT_DIR, 'discovered-urls.json')
  if (!fs.existsSync(discoveredPath)) {
    console.error('[scrape] Run discover.ts first so output/discovered-urls.json exists.')
    process.exit(1)
  }
  const discovered = JSON.parse(fs.readFileSync(discoveredPath, 'utf-8')) as DiscoveredUrl[]
  scrapeAllPages(discovered).catch((err) => {
    console.error('[scrape] Fatal error:', err)
    process.exit(1)
  })
}
