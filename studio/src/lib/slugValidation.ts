import type { SlugValidationContext } from 'sanity'

/**
 * Ensures slug uniqueness per document type and language (`en` vs `es`),
 * so English and Spanish counterparts can safely share identical slugs when needed.
 */
export async function isUniqueAcrossSameLanguage(
  slug: string,
  context: SlugValidationContext
): Promise<boolean> {
  const { document, getClient } = context
  if (!document?._id || !document._type) return true

  const client = getClient({ apiVersion: '2024-10-01' })
  const baseId = document._id.replace(/^drafts\./, '')
  const language = (document as { language?: string }).language ?? 'en'

  const query = `!defined(*[
    _type == $type &&
    !(_id in [$draft, $published]) &&
    slug.current == $slug &&
    coalesce(language, "en") == $language
  ][0]._id)`

  return client.fetch<boolean>(query, {
    type: document._type,
    draft: `drafts.${baseId}`,
    published: baseId,
    slug,
    language,
  })
}
