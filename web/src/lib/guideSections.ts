import type { PortableTextBlock, PortableTextContent } from '@/types/sanity';
import { sanitizeEscapedText } from '@/lib/sanitizeText';

export interface GuideSectionChunk {
  id: string;
  numberLabel: string;
  title: string;
  headingBlock: PortableTextBlock;
  bodyBlocks: PortableTextBlock[];
  previewBlocks: PortableTextBlock[];
  overflowBlocks: PortableTextBlock[];
  isTrimmed: boolean;
  wordCount: number;
}

export interface ParsedGuideContent {
  introBlocks: PortableTextBlock[];
  sections: GuideSectionChunk[];
  totalWords: number;
  readingMinutes: number | null;
}

export function extractBlockPlainText(block: PortableTextBlock | null | undefined): string {
  if (!block || !Array.isArray(block.children)) return '';
  return sanitizeEscapedText(
    block.children
      .map((span) => (typeof span?.text === 'string' ? span.text : ''))
      .join('')
  );
}

function countWordsInText(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countPortableTextWords(blocks: PortableTextContent | null | undefined): number {
  if (!Array.isArray(blocks) || blocks.length === 0) return 0;
  let total = 0;
  for (const block of blocks) {
    total += countWordsInText(extractBlockPlainText(block));
  }
  return total;
}

export function estimatePortableTextReadingMinutes(
  blocks: PortableTextContent | null | undefined
): number | null {
  const words = countPortableTextWords(blocks);
  if (words === 0) return null;
  return Math.max(1, Math.round(words / 200));
}

function toDeterministicSectionId(title: string, fallbackIndex: number, usedIds: Set<string>): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  const base = normalized ? `sec-${normalized}` : `sec-section-${fallbackIndex}`;
  let candidate = base;
  let suffix = 2;
  while (usedIds.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate;
}

function isSubstantialParagraph(block: PortableTextBlock): boolean {
  if (!block || block._type !== 'block') return false;
  if (block.listItem) return false;
  const style = block.style || 'normal';
  if (style !== 'normal') return false;
  const text = extractBlockPlainText(block);
  return countWordsInText(text) >= 12 || text.length >= 65;
}

function isHeadingBlock(block: PortableTextBlock): boolean {
  if (!block || block._type !== 'block') return false;
  return ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(block.style || '');
}

function splitLongSectionBlocks(bodyBlocks: PortableTextBlock[]): {
  previewBlocks: PortableTextBlock[];
  overflowBlocks: PortableTextBlock[];
  isTrimmed: boolean;
} {
  if (bodyBlocks.length <= 2) {
    return {
      previewBlocks: bodyBlocks,
      overflowBlocks: [],
      isTrimmed: false,
    };
  }

  const totalWords = countPortableTextWords(bodyBlocks);
  const substantialCount = bodyBlocks.filter(isSubstantialParagraph).length;

  if (substantialCount <= 2 && totalWords <= 140) {
    return {
      previewBlocks: bodyBlocks,
      overflowBlocks: [],
      isTrimmed: false,
    };
  }

  let splitIdx = 0;
  let seenSubstantial = 0;
  let previewWords = 0;

  for (let i = 0; i < bodyBlocks.length; i++) {
    const block = bodyBlocks[i];
    const blockWords = countWordsInText(extractBlockPlainText(block));

    splitIdx = i + 1;
    previewWords += blockWords;

    if (isSubstantialParagraph(block)) {
      seenSubstantial += 1;
    }

    // Stop cleanly after 1-2 substantial paragraphs or ~95 preview words
    if (seenSubstantial >= 2 || (seenSubstantial >= 1 && previewWords >= 90 && i >= 1)) {
      break;
    }

    if (i >= 2 && previewWords >= 75) {
      break;
    }
  }

  // Never end preview on a sub-heading that would orphan its content
  while (splitIdx > 1 && isHeadingBlock(bodyBlocks[splitIdx - 1])) {
    splitIdx -= 1;
  }

  // Ensure list runs aren't truncated prematurely after 1 lonely bullet if a 2-3 item list opens the section
  while (
    splitIdx < bodyBlocks.length &&
    bodyBlocks[splitIdx - 1]?.listItem &&
    bodyBlocks[splitIdx]?.listItem &&
    splitIdx < 4
  ) {
    splitIdx += 1;
  }

  const previewBlocks = bodyBlocks.slice(0, splitIdx);
  const overflowBlocks = bodyBlocks.slice(splitIdx);
  const overflowWords = countPortableTextWords(overflowBlocks);

  // Only trim when meaningful overflow content remains
  if (
    previewBlocks.length === 0 ||
    overflowBlocks.length === 0 ||
    (overflowBlocks.length === 1 && overflowWords < 18)
  ) {
    return {
      previewBlocks: bodyBlocks,
      overflowBlocks: [],
      isTrimmed: false,
    };
  }

  return {
    previewBlocks,
    overflowBlocks,
    isTrimmed: true,
  };
}

function hasRenderableBlockContent(block: PortableTextBlock | null | undefined): boolean {
  if (!block) return false;
  if (block._type !== 'block') return true;
  return extractBlockPlainText(block).length > 0;
}

/**
 * Splits a Portable Text article body at every `h2` boundary into scannable,
 * numbered visual sections with deterministic anchor IDs and smart overflow trimming.
 */
export function parseGuidePortableText(
  blocks: PortableTextContent | null | undefined
): ParsedGuideContent {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return {
      introBlocks: [],
      sections: [],
      totalWords: 0,
      readingMinutes: null,
    };
  }

  const cleanBlocks = blocks.filter(hasRenderableBlockContent);
  const introBlocks: PortableTextBlock[] = [];
  const sections: GuideSectionChunk[] = [];
  const usedIds = new Set<string>();

  let currentHeading: PortableTextBlock | null = null;
  let currentBody: PortableTextBlock[] = [];

  const flushSection = () => {
    const heading = currentHeading;
    if (!heading) return;
    const index = sections.length + 1;
    const title = extractBlockPlainText(heading) || `Section ${index}`;
    const id = toDeterministicSectionId(title, index, usedIds);
    const { previewBlocks, overflowBlocks, isTrimmed } = splitLongSectionBlocks(currentBody);

    sections.push({
      id,
      numberLabel: String(index).padStart(2, '0'),
      title,
      headingBlock: heading,
      bodyBlocks: currentBody,
      previewBlocks,
      overflowBlocks,
      isTrimmed,
      wordCount: countPortableTextWords(currentBody),
    });

    currentHeading = null;
    currentBody = [];
  };

  for (const block of cleanBlocks) {
    if (block._type === 'block' && block.style === 'h2' && !block.listItem) {
      flushSection();
      currentHeading = block;
      continue;
    }

    if (currentHeading) {
      currentBody.push(block);
    } else {
      introBlocks.push(block);
    }
  }

  flushSection();

  const totalWords = countPortableTextWords(cleanBlocks);
  const readingMinutes = totalWords > 0 ? Math.max(1, Math.round(totalWords / 200)) : null;

  return {
    introBlocks,
    sections,
    totalWords,
    readingMinutes,
  };
}
