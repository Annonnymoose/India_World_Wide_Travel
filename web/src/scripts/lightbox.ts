/**
 * Lazy-loaded PhotoSwipe lightbox initializer.
 * Only downloads PhotoSwipe JS/CSS when `.pswp-gallery` elements exist on the page.
 * Appends directly to `document.body` outside `#smooth-wrapper` and pauses ScrollSmoother while open.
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
    appendToEl: document.body,
    bgOpacity: 0.92,
    showHideAnimationType: 'fade',
  });

  lightbox.on('beforeOpen', () => {
    window.__siteMotion?.pauseScroll('lightbox');
  });

  lightbox.on('close', () => {
    window.__siteMotion?.resumeScroll('lightbox');
  });

  lightbox.on('destroy', () => {
    window.__siteMotion?.resumeScroll('lightbox');
  });

  lightbox.init();
}
