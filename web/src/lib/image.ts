import { createImageUrlBuilder, type SanityImageSource } from '@sanity/image-url';
import { SANITY_DATASET, SANITY_PROJECT_ID, isSanityConfigured } from './sanity';
import type { SanityImageField } from '@/types/sanity';

const DEFAULT_WIDTHS = [400, 800, 1200, 1600] as const;

const imageBuilder = isSanityConfigured
  ? createImageUrlBuilder({
      projectId: SANITY_PROJECT_ID,
      dataset: SANITY_DATASET,
    })
  : null;

/**
 * Type guard verifying a Sanity image source contains a valid asset reference or ID.
 * Returns false cleanly for blank (`needsPhoto: true`) editorial slots.
 */
export function hasSanityImage(
  source: SanityImageSource | SanityImageField | null | undefined
): source is SanityImageSource {
  if (!source) return false;

  if (typeof source === 'string') {
    return source.trim().length > 0;
  }

  if (typeof source === 'object') {
    if ('asset' in source && source.asset) {
      const asset = source.asset as { _ref?: string; _id?: string; url?: string };
      return Boolean(asset._ref || asset._id || asset.url);
    }
    if ('_ref' in source && typeof source._ref === 'string') {
      return source._ref.trim().length > 0;
    }
    if ('_id' in source && typeof source._id === 'string') {
      return source._id.trim().length > 0;
    }
  }

  return false;
}

export interface BuildImageUrlOptions {
  width?: number;
  height?: number;
  quality?: number;
  fit?: 'clip' | 'crop' | 'fill' | 'fillmax' | 'max' | 'scale' | 'min';
}

/**
 * Null-safe Sanity CDN image URL generator.
 * Always defaults to `.auto('format').fit('max')` for WebP/AVIF delivery.
 * Returns `null` when image is absent instead of throwing at build time.
 */
export function buildImageUrl(
  source: SanityImageSource | SanityImageField | null | undefined,
  options: BuildImageUrlOptions = {}
): string | null {
  if (!imageBuilder || !hasSanityImage(source)) {
    return null;
  }

  const { width, height, quality = 82, fit = 'max' } = options;

  let builder = imageBuilder.image(source).auto('format').fit(fit).quality(quality);

  if (width) {
    builder = builder.width(Math.round(width));
  }

  if (height) {
    builder = builder.height(Math.round(height));
  }

  return builder.url();
}

export interface ResponsiveImageAttributes {
  src: string;
  srcset: string;
  width?: number;
  height?: number;
  alt: string;
  lqip?: string;
}

/**
 * Builds responsive `src` + `srcset` attributes across `[400, 800, 1200, 1600]` widths.
 * Returns `null` safely if the Sanity image field is empty (`needsPhoto: true`).
 */
export function getResponsiveImageProps(
  source: SanityImageField | null | undefined,
  options: {
    altFallback?: string;
    aspectRatio?: number;
    widths?: readonly number[];
    quality?: number;
    fit?: BuildImageUrlOptions['fit'];
    defaultWidth?: number;
  } = {}
): ResponsiveImageAttributes | null {
  if (!hasSanityImage(source)) {
    return null;
  }

  const {
    altFallback = '',
    aspectRatio,
    widths = DEFAULT_WIDTHS,
    quality = 82,
    fit = aspectRatio ? 'crop' : 'max',
    defaultWidth = 800,
  } = options;

  const fallbackDimensions = source.asset?.metadata?.dimensions;
  const resolvedAspect = aspectRatio ?? fallbackDimensions?.aspectRatio;
  const defaultHeight = resolvedAspect ? Math.round(defaultWidth / resolvedAspect) : undefined;

  const src = buildImageUrl(source, {
    width: defaultWidth,
    height: fit === 'crop' ? defaultHeight : undefined,
    quality,
    fit,
  });

  if (!src) {
    return null;
  }

  const srcset = widths
    .map((w) => {
      const h = fit === 'crop' && resolvedAspect ? Math.round(w / resolvedAspect) : undefined;
      const url = buildImageUrl(source, { width: w, height: h, quality, fit });
      return url ? `${url} ${w}w` : null;
    })
    .filter((entry): entry is string => entry !== null)
    .join(', ');

  return {
    src,
    srcset,
    width: defaultWidth,
    height: defaultHeight ?? (fallbackDimensions ? Math.round(defaultWidth / fallbackDimensions.aspectRatio) : undefined),
    alt: source.alt?.trim() || altFallback,
    lqip: source.asset?.metadata?.lqip,
  };
}
