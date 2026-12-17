import type {
  Locale,
  PortableTextBlock,
  PortableTextContent,
  PortableTextMarkDef,
  PortableTextSpan,
} from '@/types/sanity';
import { sanitizePortableTextBlock } from '@/lib/sanitizeText';

const DEFAULT_CONTACT_EMAIL = 'info@indiaworldwidetravel.com';

const DIRECT_LEGACY_PATH_REWRITES: Record<string, string> = {
  '/index.php': '/',
  '/home': '/',
  '/es/home': '/es',
  '/es/sobre-nosotros': '/es/pagina/sobre-nosotros',
  '/about-us': '/page/about-us',
  '/about': '/page/about-us',
  '/contact': '/contact-us',
  '/es/contact': '/es/contacto',
  '/faqs': '/faq',
  '/testimonials': '/testimonial',
  '/packages': '/india-tour-packages',
  '/es/packages': '/es/paquetes-turisticos-india',
  '/package/south-india-luxury-private-tour': '/package/south-lndia-luxury-private-tour',
  '/package/snow-leopard-safari-tour-in-ladakh': '/package/snow-leopard-safari-your-in-ladakh',
  '/yoga-and-meditation-destinations-in-india': '/yoga-and-meditation-destinations-ini-ndia',
};

const warnedDeadPaths = new Set<string>();

function decodeCloudflareEmailHex(hex: string): string | null {
  const cleanHex = hex.trim();
  if (!/^[0-9a-fA-F]{4,}$/.test(cleanHex)) return null;
  const key = parseInt(cleanHex.slice(0, 2), 16);
  if (Number.isNaN(key)) return null;

  let decoded = '';
  for (let i = 2; i < cleanHex.length; i += 2) {
    const byte = parseInt(cleanHex.slice(i, i + 2), 16);
    if (Number.isNaN(byte)) return null;
    decoded += String.fromCharCode(byte ^ key);
  }
  return decoded.includes('@') ? decoded : null;
}

function normalizePathSlashes(rawPath: string): string {
  let clean = rawPath.trim();
  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }
  clean = clean.replace(/\/{2,}/g, '/');
  if (clean === '/index.php') {
    clean = '/';
  } else if (clean.startsWith('/index.php/')) {
    clean = clean.slice('/index.php'.length) || '/';
  }
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  return clean || '/';
}

export type LegacyHrefResolution =
  | { action: 'keep'; href: string; isExternal: boolean }
  | { action: 'email'; href: string; email: string }
  | { action: 'unwrap'; reason: string };

/**
 * Normalizes legacy links inside migrated Sanity Portable Text:
 * - Rewrites `/author/*` and `indiaworldwidetravel.com/author/*` to `/page/about-us` or `/es/pagina/sobre-nosotros`
 * - Decodes/rewrites `/cdn-cgi/l/email-protection` links to `mailto:info@indiaworldwidetravel.com`
 * - Normalizes absolute `indiaworldwidetravel.com` URLs to clean relative paths
 * - Remaps known redirect aliases/typos straight to their canonical destination
 * - Unwraps dead internal links that do not resolve to any live site route
 */
export function resolveLegacyPortableTextHref(
  rawHref: string | undefined,
  lang: Locale,
  validInternalPaths?: Set<string>
): LegacyHrefResolution {
  const trimmed = typeof rawHref === 'string' ? rawHref.trim() : '';
  if (!trimmed) {
    return { action: 'unwrap', reason: 'empty href' };
  }

  if (trimmed.startsWith('#') || /^mailto:/i.test(trimmed) || /^tel:/i.test(trimmed)) {
    return { action: 'keep', href: trimmed, isExternal: false };
  }

  // Reject unsafe scripting schemes
  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return { action: 'unwrap', reason: 'unsafe scheme' };
  }

  // Cloudflare email obfuscation links (with or without `#hex`)
  if (
    /^\/?cdn-cgi\/l\/email-protection/i.test(trimmed) ||
    /^https?:\/\/(?:www\.)?indiaworldwidetravel\.com\/cdn-cgi\/l\/email-protection/i.test(trimmed)
  ) {
    const hashPart = trimmed.split('#')[1] || '';
    const decoded = decodeCloudflareEmailHex(hashPart) || DEFAULT_CONTACT_EMAIL;
    return {
      action: 'email',
      href: `mailto:${decoded}`,
      email: decoded,
    };
  }

  // External HTTP(S) domains (leave untouched)
  if (/^https?:\/\//i.test(trimmed)) {
    if (!/^https?:\/\/(?:www\.)?indiaworldwidetravel\.com(?:\/|\?|#|$)/i.test(trimmed)) {
      return { action: 'keep', href: trimmed, isExternal: true };
    }
  } else if (trimmed.startsWith('//')) {
    return { action: 'keep', href: trimmed, isExternal: true };
  }

  // Strip site origin if internal absolute URL
  const withoutOrigin = trimmed.replace(
    /^https?:\/\/(?:www\.)?indiaworldwidetravel\.com/i,
    ''
  );
  const [beforeHash, hashPart] = withoutOrigin.split('#');
  const [rawPathOnly] = beforeHash.split('?');

  // Preserve pure hash links like `https://www.indiaworldwidetravel.com/#section`
  if ((!rawPathOnly || rawPathOnly === '') && hashPart) {
    return { action: 'keep', href: `#${hashPart}`, isExternal: false };
  }

  let normalizedPath = normalizePathSlashes(rawPathOnly || '/');

  // Rewrite legacy author archive links cleanly to localized About Us page
  const lowerPath = normalizedPath.toLowerCase();
  if (lowerPath === '/author' || lowerPath.startsWith('/author/')) {
    normalizedPath = lang === 'es' ? '/es/pagina/sobre-nosotros' : '/page/about-us';
  } else if (lowerPath === '/es/author' || lowerPath.startsWith('/es/author/')) {
    normalizedPath = '/es/pagina/sobre-nosotros';
  }

  const directRewrite = DIRECT_LEGACY_PATH_REWRITES[normalizedPath.toLowerCase()];
  if (directRewrite) {
    normalizedPath = directRewrite;
  }

  if (validInternalPaths && validInternalPaths.size > 0) {
    if (!validInternalPaths.has(normalizedPath)) {
      // Check common alternate prefix variants cleanly before unwrapping
      const candidates = [
        normalizedPath.toLowerCase(),
        normalizedPath.startsWith('/en/') ? normalizedPath.slice(3) : '',
        !normalizedPath.startsWith('/package/') && !normalizedPath.startsWith('/packages/')
          ? `/package${normalizedPath}`
          : '',
        !normalizedPath.startsWith('/packages/') && !normalizedPath.startsWith('/package/')
          ? `/packages${normalizedPath}`
          : '',
      ].filter(Boolean);

      const recovered = candidates.find((candidate) => validInternalPaths.has(candidate));
      if (recovered) {
        normalizedPath = recovered;
      } else {
        if (!warnedDeadPaths.has(normalizedPath)) {
          warnedDeadPaths.add(normalizedPath);
          console.warn(
            `[pt-link] Unwrapping dead internal Portable Text link: "${trimmed}" (resolved: "${normalizedPath}")`
          );
        }
        return { action: 'unwrap', reason: `unmapped path ${normalizedPath}` };
      }
    }
  }

  const finalHref = hashPart ? `${normalizedPath}#${hashPart}` : normalizedPath;
  return { action: 'keep', href: finalHref, isExternal: false };
}

export function hasInternalPortableTextLinks(
  blocks: PortableTextContent | string | null | undefined
): boolean {
  if (!Array.isArray(blocks) || blocks.length === 0) return false;
  return blocks.some((block) => {
    const hasProtectedText =
      Array.isArray(block?.children) &&
      block.children.some(
        (span) => typeof span?.text === 'string' && /\[email(?:\s|\u00a0)*protected\]/i.test(span.text)
      );
    if (hasProtectedText) return true;

    return Array.isArray(block?.markDefs)
      ? block.markDefs.some((def) => {
          if (def?._type !== 'link' || typeof def.href !== 'string') return false;
          const href = def.href.trim();
          if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(href)) {
            return false;
          }
          if (/^https?:\/\//i.test(href)) {
            return /indiaworldwidetravel\.com/i.test(href);
          }
          return !href.startsWith('//');
        })
      : false;
  });
}

/**
 * Returns a cleaned Portable Text array with normalized internal links, decoded Cloudflare
 * email links/text (`[email protected]`), and dead internal links safely unwrapped.
 */
export function normalizePortableTextLinks(
  blocks: PortableTextContent,
  lang: Locale,
  validInternalPaths?: Set<string>
): PortableTextContent {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return blocks;
  }

  return blocks.map((block: PortableTextBlock): PortableTextBlock => {
    const rawDefs = Array.isArray(block.markDefs) ? block.markDefs : [];
    const hasEmailText =
      Array.isArray(block.children) &&
      block.children.some(
        (span) => typeof span?.text === 'string' && /\[email\s*protected\]/i.test(span.text)
      );

    if (rawDefs.length === 0 && !hasEmailText) {
      return sanitizePortableTextBlock(block);
    }

    const emailByMarkKey = new Map<string, string>();
    const removedMarkKeys = new Set<string>();
    const nextMarkDefs: PortableTextMarkDef[] = [];

    for (const def of rawDefs) {
      if (!def || def._type !== 'link') {
        nextMarkDefs.push(def);
        continue;
      }

      const resolved = resolveLegacyPortableTextHref(def.href, lang, validInternalPaths);
      if (resolved.action === 'unwrap') {
        removedMarkKeys.add(def._key);
        continue;
      }

      if (resolved.action === 'email') {
        emailByMarkKey.set(def._key, resolved.email);
        nextMarkDefs.push({
          ...def,
          href: resolved.href,
          blank: false,
        });
        continue;
      }

      nextMarkDefs.push({
        ...def,
        href: resolved.href,
      });
    }

    const nextChildren: PortableTextSpan[] = (block.children || []).map(
      (span: PortableTextSpan): PortableTextSpan => {
        const currentMarks = Array.isArray(span.marks) ? span.marks : [];
        const filteredMarks =
          removedMarkKeys.size > 0
            ? currentMarks.filter((markKey) => !removedMarkKeys.has(markKey))
            : currentMarks;

        let nextText = span.text;
        const matchingEmailKey = filteredMarks.find((markKey) => emailByMarkKey.has(markKey));
        const replacementEmail =
          (matchingEmailKey ? emailByMarkKey.get(matchingEmailKey) : undefined) ||
          DEFAULT_CONTACT_EMAIL;

        if (typeof nextText === 'string' && /\[email\s*protected\]/i.test(nextText)) {
          nextText = nextText.replace(/\[email(?:\s|\u00a0)*protected\]/gi, replacementEmail);
        }

        if (filteredMarks === currentMarks && nextText === span.text) {
          return span;
        }

        return {
          ...span,
          marks: filteredMarks,
          text: nextText,
        };
      }
    );

    return sanitizePortableTextBlock({
      ...block,
      markDefs: nextMarkDefs,
      children: nextChildren,
    });
  });
}
