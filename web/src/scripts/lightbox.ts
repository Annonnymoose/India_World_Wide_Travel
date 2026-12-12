/**
 * Lazy-loaded PhotoSwipe lightbox initializer.
 * Only downloads PhotoSwipe JS/CSS when `.pswp-gallery` elements exist on the page.
 */
export async function initLightboxes(): Promise<void> {
  if (typeof window === 'undefined') return;

  const galleries = document.querySelectorAll<HTMLElement>('.pswp-gallery');
  if (galleries.length === 0) return;

  const [{ default: PhotoSwipeLightbox }] = await Promise.all([
    import('photoswipe/lightbox'),
    import('photoswipe/style.css'),
  ]);

  const lightbox = new PhotoSwipeLightbox({
    gallery: '.pswp-gallery',
    children: 'a[data-pswp-width]',
    pswpModule: () => import('photoswipe'),
    bgOpacity: 0.92,
    showHideAnimationType: 'fade',
  });

  lightbox.init();
}
