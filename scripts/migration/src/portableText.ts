import * as cheerio from 'cheerio'
import { htmlToBlocks } from '@portabletext/block-tools'
import { Schema } from '@sanity/schema'
import { uuid } from '@sanity/uuid'
import { JSDOM } from 'jsdom'

const compiledSchema = Schema.compile({
  name: 'iwwtMigration',
  types: [
    {
      type: 'object',
      name: 'richTextHolder',
      fields: [
        {
          name: 'body',
          title: 'Body',
          type: 'array',
          of: [
            {
              type: 'block',
              styles: [
                { title: 'Normal', value: 'normal' },
                { title: 'Heading 2', value: 'h2' },
                { title: 'Heading 3', value: 'h3' },
                { title: 'Heading 4', value: 'h4' },
                { title: 'Quote', value: 'blockquote' },
              ],
              lists: [
                { title: 'Bullet', value: 'bullet' },
                { title: 'Numbered', value: 'number' },
              ],
              marks: {
                decorators: [
                  { title: 'Strong', value: 'strong' },
                  { title: 'Emphasis', value: 'em' },
                ],
                annotations: [
                  {
                    name: 'link',
                    type: 'object',
                    title: 'Link',
                    fields: [
                      { name: 'href', type: 'string', title: 'URL' },
                      { name: 'blank', type: 'boolean', title: 'Open in new tab' },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    },
  ],
})

const richTextHolder = compiledSchema.get('richTextHolder') as {
  fields: Array<{ name: string; type: unknown }>
}
const blockContentType = richTextHolder.fields.find((f) => f.name === 'body')!.type

export interface PortableTextBlock {
  _key: string
  _type: 'block'
  style?: string
  listItem?: string
  level?: number
  markDefs?: Array<{ _key: string; _type: string; [k: string]: unknown }>
  children: Array<{
    _key: string
    _type: 'span'
    marks?: string[]
    text: string
  }>
}

/**
 * Single shared JSDOM window reused across the entire migration so thousands of
 * HTML->PortableText conversions never leak JSDOM Window/VM objects in the heap.
 */
let sharedDom: JSDOM | null = null

function getSharedDom(): JSDOM {
  if (!sharedDom) {
    sharedDom = new JSDOM('<!doctype html><html><head></head><body></body></html>')
  }
  return sharedDom
}

export function closePortableTextDom(): void {
  if (sharedDom) {
    sharedDom.window.close()
    sharedDom = null
  }
}

/**
 * Lightweight Cheerio sanitization (no JSDOM allocated).
 */
function sanitizeLegacyHtml(rawHtml: string): string {
  const $ = cheerio.load(rawHtml)

  $('script, style, noscript, form, iframe, svg, button').remove()

  $('table').each((_, table) => {
    const ul = $('<ul></ul>')
    $(table)
      .find('tr')
      .each((__, tr) => {
        const cells = $(tr)
          .find('th, td')
          .map((___, cell) => $(cell).text().replace(/\s+/g, ' ').trim())
          .get()
          .filter(Boolean)
        if (cells.length > 0) {
          const li = $('<li></li>').text(cells.join(' — '))
          ul.append(li)
        }
      })
    if (ul.children().length > 0) {
      $(table).replaceWith(ul)
    } else {
      $(table).remove()
    }
  })

  $('body *').each((_, el) => {
    const node = $(el)
    node.removeAttr('style').removeAttr('class').removeAttr('id')
    const tag = 'tagName' in el && typeof el.tagName === 'string' ? el.tagName.toLowerCase() : undefined
    if (tag === 'font') {
      node.replaceWith(`<span>${node.html() || ''}</span>`)
      return
    }
    if (tag && ['h1', 'h2', 'h3', 'h4', 'p', 'li'].includes(tag)) {
      const text = node.text().replace(/\u00a0/g, ' ').trim()
      if (!text && node.find('img').length === 0) {
        node.remove()
      }
    }
  })

  return ($('body').html() || '').trim()
}

function ensureKeysAndCleanBlocks(blocks: unknown[]): PortableTextBlock[] {
  const result: PortableTextBlock[] = []

  for (const raw of blocks) {
    if (!raw || typeof raw !== 'object') continue
    const block = raw as Record<string, unknown>
    if (block._type !== 'block') continue

    const childrenRaw = Array.isArray(block.children) ? block.children : []
    const children = childrenRaw
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .map((child) => ({
        _key: uuid(),
        _type: 'span' as const,
        marks: Array.isArray(child.marks) ? (child.marks as string[]) : [],
        text: typeof child.text === 'string' ? child.text.replace(/\u00a0/g, ' ') : '',
      }))

    const fullText = children.map((c) => c.text).join('').trim()
    if (!fullText) continue

    const markDefsRaw = Array.isArray(block.markDefs) ? block.markDefs : []
    const markDefKeyMap = new Map<string, string>()
    const markDefs = markDefsRaw
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => {
        const oldKey = typeof m._key === 'string' ? m._key : uuid()
        const newKey = uuid()
        markDefKeyMap.set(oldKey, newKey)
        return {
          ...m,
          _key: newKey,
          _type: typeof m._type === 'string' ? m._type : 'link',
        }
      })

    const remappedChildren = children.map((child) => ({
      ...child,
      marks: (child.marks || []).map((mk) => markDefKeyMap.get(mk) ?? mk),
    }))

    const cleanBlock: PortableTextBlock = {
      _key: uuid(),
      _type: 'block',
      style: typeof block.style === 'string' ? block.style : 'normal',
      ...(typeof block.listItem === 'string' ? { listItem: block.listItem } : {}),
      ...(typeof block.level === 'number' ? { level: block.level } : {}),
      markDefs,
      children: remappedChildren,
    }

    result.push(cleanBlock)
  }

  return result
}

export function htmlToPortableText(rawHtml: string | undefined | null): PortableTextBlock[] {
  if (!rawHtml || !rawHtml.trim()) return []

  const cleaned = sanitizeLegacyHtml(rawHtml)
  if (!cleaned) return []

  const dom = getSharedDom()
  const doc = dom.window.document

  try {
    const blocks = htmlToBlocks(cleaned, blockContentType as Parameters<typeof htmlToBlocks>[1], {
      parseHtml: (html: string) => {
        const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)
        const inner = bodyMatch
          ? bodyMatch[1]
          : html.replace(/<\/?(?:html|head)[^>]*>/gi, '')
        doc.body.innerHTML = inner
        return doc
      },
    })

    const normalized = ensureKeysAndCleanBlocks(blocks)
    if (normalized.length > 0) return normalized

    const plainText = cheerio.load(cleaned)('body').text().replace(/\u00a0/g, ' ').trim()
    if (!plainText) return []
    return [
      {
        _key: uuid(),
        _type: 'block',
        style: 'normal',
        markDefs: [],
        children: [{ _key: uuid(), _type: 'span', marks: [], text: plainText }],
      },
    ]
  } finally {
    // Release parsed DOM child nodes immediately after conversion
    doc.body.innerHTML = ''
  }
}

export function plainTextToPortableText(text: string | undefined | null): PortableTextBlock[] {
  if (!text || !text.trim()) return []
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((paragraph) => ({
      _key: uuid(),
      _type: 'block' as const,
      style: 'normal',
      markDefs: [],
      children: [{ _key: uuid(), _type: 'span' as const, marks: [], text: paragraph }],
    }))
}
