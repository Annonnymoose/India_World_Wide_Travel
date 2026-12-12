/**
 * Lightweight, lazy-loaded GSAP scroll reveal utility.
 * - Never hides above-the-fold hero elements.
 * - Strictly honors `prefers-reduced-motion: reduce`.
 * - Falls back silently with elements visible (`opacity: 1`) if JS or GSAP is unavailable.
 */
export async function initMotion(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (targets.length === 0) return;

  const { gsap } = await import('gsap');

  if (!('IntersectionObserver' in window)) {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target as HTMLElement);

      if (visible.length === 0) return;

      gsap.fromTo(
        visible,
        { y: 18, opacity: 0.01 },
        {
          y: 0,
          opacity: 1,
          duration: 0.55,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );

      for (const el of visible) {
        observer.unobserve(el);
      }
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -6% 0px',
    }
  );

  for (const el of targets) {
    // Do not animate elements already clearly inside the initial viewport fold
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.85) {
      continue;
    }
    observer.observe(el);
  }
}
