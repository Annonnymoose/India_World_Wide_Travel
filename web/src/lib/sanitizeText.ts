import type {
  PortableTextBlock,
  PortableTextContent,
  PortableTextSpan,
} from '@/types/sanity';

const ESCAPED_SEQUENCE_RE = /\\+(?:r\\+n|r|n|t)/gi;
const ESCAPED_CHAR_RE = /\\(['"/])/g;
const RAW_CONTROL_WS_RE = /[\u2028\u2029\r\n\t]+/g;
const EMAIL_PROTECTED_RE = /\[email(?:\s|\u00a0)*protected\]/gi;
const THIRTY_PLUS_YEARS_EN_RE = /\b(?:over\s+)?30\+?\s*(years?)\b/gi;
const THIRTY_PLUS_YEARS_ES_RE = /\b(?:m[aá]s\s+de\s+)?30\+?\s*(a[nñ]os?)\b/gi;
const THIRTY_PLUS_EXACT_RE = /(^|\s)30\+(?=\s|$)/g;

/**
 * Strips literal escaped whitespace sequences (`\r\n`, `\n`, `\r`, `\t`),
 * stray escaped quotes/slashes, and control whitespace while keeping single
 * word boundaries between adjacent inline spans intact.
 */
export function sanitizeInlineText(value: string): string {
  if (!value) return value;
  return value
    .replace(EMAIL_PROTECTED_RE, 'info@indiaworldwidetravel.com')
    .replace(ESCAPED_SEQUENCE_RE, ' ')
    .replace(ESCAPED_CHAR_RE, '$1')
    .replace(RAW_CONTROL_WS_RE, ' ')
    .replace(/ {2,}/g, ' ');
}

/**
 * Strips/normalizes literal escaped sequences (`\r\n`, `\n`, `\r`, `\t`) and
 * trims outer whitespace for standalone strings (titles, excerpts, plain text).
 */
export function sanitizeEscapedText(value: string | null | undefined): string {
  if (!value) return '';
  return sanitizeInlineText(value).trim();
}

/**
 * Sanitizes every span inside a Portable Text block while keeping single word
 * boundaries intact between adjacent styled spans.
 */
export function sanitizePortableTextBlock(block: PortableTextBlock): PortableTextBlock {
  if (!block || !Array.isArray(block.children) || block.children.length === 0) {
    return block;
  }

  let changed = false;
  const lastIdx = block.children.length - 1;
  const nextChildren: PortableTextSpan[] = block.children.map((span, idx) => {
    if (!span || typeof span.text !== 'string') return span;
    let nextText = sanitizeInlineText(span.text);
    if (idx === 0) {
      nextText = nextText.replace(/^ +/, '');
    }
    if (idx === lastIdx) {
      nextText = nextText.replace(/ +$/, '');
    }
    if (nextText !== span.text) {
      changed = true;
      return {
        ...span,
        text: nextText,
      };
    }
    return span;
  });

  if (!changed) {
    return block;
  }

  return {
    ...block,
    children: nextChildren,
  };
}

/**
 * Normalizes legacy "30+" / "30 years" / "30 años" experience claims to "10+".
 */
export function normalizeExperienceYearsText(value: string): string {
  if (!value) return value;
  return value
    .replace(THIRTY_PLUS_YEARS_EN_RE, (match, unit: string) =>
      /^over\s+/i.test(match) ? `10+ ${unit}` : `10+ ${unit}`
    )
    .replace(THIRTY_PLUS_YEARS_ES_RE, (match, unit: string) =>
      /^m[aá]s\s+de\s+/i.test(match) ? `Más de 10 ${unit}` : `10+ ${unit}`
    )
    .replace(THIRTY_PLUS_EXACT_RE, '$110+');
}

/**
 * Normalizes "30+" / "30 years" / "30 años" experience claims inside a Portable Text block.
 */
export function normalizeExperiencePortableTextBlock(
  block: PortableTextBlock
): PortableTextBlock {
  if (!block || !Array.isArray(block.children) || block.children.length === 0) {
    return block;
  }

  let changed = false;
  const nextChildren: PortableTextSpan[] = block.children.map((span) => {
    if (!span || typeof span.text !== 'string') return span;
    const nextText = normalizeExperienceYearsText(span.text);
    if (nextText !== span.text) {
      changed = true;
      return { ...span, text: nextText };
    }
    return span;
  });

  return changed ? { ...block, children: nextChildren } : block;
}

/**
 * Sanitizes literal escape artifacts across an entire Portable Text document.
 */
export function sanitizePortableTextBlocks(blocks: PortableTextContent): PortableTextContent {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return blocks;
  }
  return blocks.map(sanitizePortableTextBlock);
}
