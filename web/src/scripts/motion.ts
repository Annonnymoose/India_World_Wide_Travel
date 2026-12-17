import { gsap } from 'gsap';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export interface SiteMotionApi {
  pauseScroll: (source?: string) => void;
  resumeScroll: (source?: string) => void;
  scrollTo: (target: string | HTMLElement | number, smooth?: boolean, position?: string) => void;
  refresh: (safe?: boolean) => void;
}

declare global {
  interface Window {
    __siteMotion?: SiteMotionApi;
  }
}

let smootherInstance: ScrollSmoother | null = null;
let initialized = false;
let refreshTimer: number | null = null;
let isScrolledPastHeader = false;
let syncScrollbarHook: (() => void) | null = null;
const activeLocks = new Set<string>();
const animatedSet = new WeakSet<Element>();

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isElementVisible(el: HTMLElement): boolean {
  return el.offsetParent !== null || getComputedStyle(el).position === 'fixed';
}

function findAnchorTarget(rawHash: string): HTMLElement | null {
  const clean = rawHash.replace(/^#/, '').trim();
  if (!clean) return null;

  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    decoded = clean;
  }

  const byId = document.getElementById(decoded) || document.getElementById(clean);
  if (byId) return byId;

  try {
    return document.querySelector<HTMLElement>(`#${CSS.escape(decoded)}`);
  } catch {
    return null;
  }
}

function setActiveTocSection(sectionId: string): void {
  if (!sectionId) return;
  const selector = `#${sectionId}`;
  const links = document.querySelectorAll<HTMLElement>('[data-toc-link]');

  links.forEach((link) => {
    const isMatch = link.getAttribute('data-toc-link') === selector || link.getAttribute('href') === selector;
    link.setAttribute('data-active', isMatch ? 'true' : 'false');
    if (isMatch) {
      link.setAttribute('aria-current', 'true');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  const mobileActiveLabel = document.querySelector<HTMLElement>('[data-toc-active-label]');
  if (mobileActiveLabel) {
    const activeLink = document.querySelector<HTMLElement>(
      `[data-toc-link="${CSS.escape(selector)}"][data-toc-title]`
    );
    const title = activeLink?.getAttribute('data-toc-title');
    if (title) {
      mobileActiveLabel.textContent = title;
    }
  }
}

function settleVisibleRevealFallbacks(): void {
  const threshold = window.innerHeight * 0.94;
  const nodes = document.querySelectorAll<HTMLElement>(
    '[data-animate], [data-animate-item], [data-reveal]'
  );

  nodes.forEach((el) => {
    if (!isElementVisible(el) || animatedSet.has(el)) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < threshold) {
      animatedSet.add(el);
      gsap.to(el, {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.45,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        overwrite: true,
      });
    }
  });
}

function sweepProgressiveImages(): void {
  const imgs = document.querySelectorAll<HTMLImageElement>('img[data-progressive-img]');
  imgs.forEach((img) => {
    if (img.complete) {
      img.classList.add('is-loaded');
      const container = img.closest('[data-progressive-media]');
      const skel = container?.querySelector('[data-skeleton]');
      if (skel) {
        skel.classList.remove('skeleton-shimmer');
        skel.remove();
      }
    }
  });
}

function initReducedMotionTocObserver(): void {
  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-toc-section]'));
  if (sections.length === 0) return;

  setActiveTocSection(sections[0].id);

  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]?.target instanceof HTMLElement && visible[0].target.id) {
        setActiveTocSection(visible[0].target.id);
      }
    },
    {
      rootMargin: '-110px 0px -65% 0px',
      threshold: 0.01,
    }
  );

  sections.forEach((sec) => observer.observe(sec));
}

function syncFloatingCtaBars(): void {
  const bars = document.querySelectorAll<HTMLElement>('[data-floating-cta]');
  if (bars.length === 0) return;

  const visible = isScrolledPastHeader && activeLocks.size === 0;
  bars.forEach((bar) => {
    if (visible) {
      bar.classList.remove('invisible', 'opacity-0', 'translate-y-4', 'pointer-events-none');
      bar.classList.add('visible', 'opacity-100', 'translate-y-0', 'pointer-events-auto');
      bar.setAttribute('aria-hidden', 'false');
      bar.removeAttribute('inert');
    } else {
      bar.classList.remove('visible', 'opacity-100', 'translate-y-0', 'pointer-events-auto');
      bar.classList.add('invisible', 'opacity-0', 'translate-y-4', 'pointer-events-none');
      bar.setAttribute('aria-hidden', 'true');
      bar.setAttribute('inert', '');
    }
  });
}

function initFloatingCtaController(useScrollTrigger: boolean): void {
  const bars = document.querySelectorAll<HTMLElement>('[data-floating-cta]');
  if (bars.length === 0) return;

  const headerEl =
    document.getElementById('site-header') ||
    document.querySelector<HTMLElement>('header');
  const getHeaderHeight = (): number => Math.max(headerEl?.offsetHeight || 80, 64);

  if (useScrollTrigger) {
    const contentEl = document.getElementById('smooth-content') || document.body;
    ScrollTrigger.create({
      id: 'floating-cta-trigger',
      trigger: contentEl,
      start: () => `${getHeaderHeight()}px top`,
      end: 'max',
      invalidateOnRefresh: true,
      onEnter: () => {
        isScrolledPastHeader = true;
        syncFloatingCtaBars();
      },
      onLeaveBack: () => {
        isScrolledPastHeader = false;
        syncFloatingCtaBars();
      },
      onRefresh: (self) => {
        isScrolledPastHeader = self.scroll() > getHeaderHeight();
        syncFloatingCtaBars();
      },
    });
    isScrolledPastHeader = (smootherInstance?.scrollTop() ?? window.scrollY) > getHeaderHeight();
    syncFloatingCtaBars();
    return;
  }

  const syncFromWindowScroll = (): void => {
    const nextPast = window.scrollY > getHeaderHeight();
    if (nextPast !== isScrolledPastHeader) {
      isScrolledPastHeader = nextPast;
      syncFloatingCtaBars();
    }
  };

  isScrolledPastHeader = window.scrollY > getHeaderHeight();
  syncFloatingCtaBars();
  window.addEventListener('scroll', syncFromWindowScroll, { passive: true });
  window.addEventListener('resize', syncFromWindowScroll, { passive: true });
}

function createMotionApi(): SiteMotionApi {
  return {
    pauseScroll(source = 'default'): void {
      activeLocks.add(source);
      if (smootherInstance) {
        smootherInstance.paused(true);
      }
      document.documentElement.classList.add('is-scroll-paused');
      syncFloatingCtaBars();
      syncScrollbarHook?.();
    },

    resumeScroll(source = 'default'): void {
      if (source === 'force') {
        activeLocks.clear();
      } else {
        activeLocks.delete(source);
      }

      if (activeLocks.size === 0) {
        if (smootherInstance) {
          smootherInstance.paused(false);
        }
        document.documentElement.classList.remove('is-scroll-paused');
      }
      syncFloatingCtaBars();
      syncScrollbarHook?.();
    },

    scrollTo(target, smooth = true, position = 'top 100px'): void {
      if (typeof target === 'number') {
        if (smootherInstance) {
          smootherInstance.scrollTo(target, smooth, position);
        } else {
          window.scrollTo({
            top: Math.max(0, target),
            behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
          });
        }
        return;
      }

      const el = typeof target === 'string' ? findAnchorTarget(target) : target;
      if (!el) return;

      if (smootherInstance) {
        smootherInstance.scrollTo(el, smooth, position);
        window.setTimeout(() => {
          ScrollTrigger.update();
          settleVisibleRevealFallbacks();
        }, smooth ? 380 : 30);
      } else {
        const rect = el.getBoundingClientRect();
        const top = Math.max(0, rect.top + window.scrollY - 100);
        window.scrollTo({
          top,
          behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
        });
      }
    },

    refresh(safe = false): void {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        if (!prefersReducedMotion()) {
          ScrollTrigger.refresh(safe);
          settleVisibleRevealFallbacks();
        }
      }, 60);
    },
  };
}

function initSmoothAnchorLinks(api: SiteMotionApi): void {
  document.addEventListener('click', (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = event.target;
    if (!(target instanceof Element)) return;

    const link = target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || link.hasAttribute('data-no-smooth-anchor')) return;

    const href = link.getAttribute('href') || '';
    if (href === '#' || href === '#0') return;

    const destination = findAnchorTarget(href);
    if (!destination) return;

    event.preventDefault();
    api.scrollTo(destination, true, 'top 100px');

    if (window.location.hash !== href) {
      try {
        window.history.pushState(null, '', href);
      } catch {
        // Ignore history restrictions
      }
    }

    if (href === '#main-content') {
      destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    }
  });
}

function setupScrollAnimations(): void {
  const mm = gsap.matchMedia();

  // Desktop-only sidebar pinning and parallax effects
  mm.add('(min-width: 1024px)', () => {
    const sidebars = Array.from(document.querySelectorAll<HTMLElement>('[data-pin-sidebar]'));

    for (const sidebar of sidebars) {
      const container = sidebar.closest<HTMLElement>('[data-pin-container]');
      if (!container) continue;

      ScrollTrigger.create({
        trigger: sidebar,
        endTrigger: container,
        start: 'top 104px',
        end: () => {
          const topOffset = Math.max(0, sidebar.offsetTop - container.offsetTop);
          const maxPin = Math.max(0, container.offsetHeight - sidebar.offsetHeight - topOffset);
          return `+=${maxPin}`;
        },
        pin: sidebar,
        pinSpacing: false,
        invalidateOnRefresh: true,
      });
    }

    // Restore any deferred desktop parallax speeds and attach ScrollSmoother effects
    if (smootherInstance) {
      const deferredParallax = Array.from(
        document.querySelectorAll<HTMLElement>('[data-desktop-speed]')
      );
      deferredParallax.forEach((el) => {
        const speed = el.getAttribute('data-desktop-speed');
        if (speed && !el.hasAttribute('data-speed')) {
          el.setAttribute('data-speed', speed);
        }
      });

      const parallaxTargets = Array.from(
        document.querySelectorAll<HTMLElement>('[data-speed]')
      );
      if (parallaxTargets.length > 0 && smootherInstance.effects().length === 0) {
        smootherInstance.effects(parallaxTargets, {});
      }
    }

    return () => {
      if (smootherInstance) {
        smootherInstance.effects().forEach((st) => st.kill());
      }
      document.querySelectorAll<HTMLElement>('[data-speed]').forEach((el) => {
        const speed = el.getAttribute('data-speed');
        if (speed) {
          el.setAttribute('data-desktop-speed', speed);
          el.removeAttribute('data-speed');
        }
        gsap.set(el, { clearProps: 'transform,willChange' });
      });
    };
  });

  // All motion-enabled viewports: scroll reveals + TOC active tracking
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const heroSecondary = Array.from(
      document.querySelectorAll<HTMLElement>('[data-hero-animate]')
    );
    if (heroSecondary.length > 0) {
      gsap.from(heroSecondary, {
        y: 12,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform',
      });
    }

    const foldThreshold = window.innerHeight * 0.9;

    // 1. Individual declarative section / element reveals
    const revealEls = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-animate="fade-up"], [data-animate="fade-in"], [data-animate="scale-in"], [data-reveal]'
      )
    );

    for (const el of revealEls) {
      if (!isElementVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top < foldThreshold) {
        animatedSet.add(el);
        continue;
      }

      const kind = el.getAttribute('data-animate') || 'fade-up';
      if (kind === 'fade-in') {
        gsap.set(el, { opacity: 0 });
      } else if (kind === 'scale-in') {
        gsap.set(el, { scale: 0.96, opacity: 0 });
      } else {
        gsap.set(el, { y: 28, opacity: 0 });
      }

      ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        once: true,
        onEnter: () => {
          animatedSet.add(el);
          gsap.to(el, {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: kind === 'fade-in' ? 0.6 : 0.7,
            ease: kind === 'fade-in' ? 'power2.out' : 'power3.out',
            clearProps: 'transform,opacity',
            overwrite: true,
          });
        },
      });
    }

    // 2. Staggered card grids via ScrollTrigger.batch()
    const grids = Array.from(
      document.querySelectorAll<HTMLElement>('[data-animate="stagger-grid"]')
    );

    for (const grid of grids) {
      const items = Array.from(
        grid.querySelectorAll<HTMLElement>('[data-animate-item]')
      ).filter((item) => {
        if (!isElementVisible(item)) return false;
        const rect = item.getBoundingClientRect();
        if (rect.top < foldThreshold) {
          animatedSet.add(item);
          return false;
        }
        return true;
      });

      if (items.length === 0) continue;

      gsap.set(items, { y: 24, opacity: 0 });

      ScrollTrigger.batch(items, {
        interval: 0.08,
        start: 'top 88%',
        once: true,
        onEnter: (batch) => {
          batch.forEach((item) => animatedSet.add(item));
          gsap.to(batch, {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            overwrite: true,
          });
        },
      });
    }

    // 3. Blog Table of Contents active section highlighting via ScrollTrigger
    const tocSections = Array.from(
      document.querySelectorAll<HTMLElement>('[data-toc-section]')
    );
    if (tocSections.length > 0) {
      setActiveTocSection(tocSections[0].id);

      for (const sec of tocSections) {
        if (!sec.id) continue;
        ScrollTrigger.create({
          trigger: sec,
          start: 'top 160px',
          end: 'bottom 160px',
          onEnter: () => setActiveTocSection(sec.id),
          onEnterBack: () => setActiveTocSection(sec.id),
        });
      }
    }
  });
}

function initCustomOverlayScrollbar(useScrollTrigger: boolean): void {
  const track = document.querySelector<HTMLElement>('[data-custom-scrollbar]');
  const thumb = document.querySelector<HTMLElement>('[data-custom-scrollbar-thumb]');
  if (!track || !thumb) return;

  const coarseQuery = window.matchMedia('(pointer: coarse)');
  let maxScroll = 0;
  let trackHeight = 0;
  let thumbHeight = 36;
  let maxThumbY = 0;
  let isHovering = false;
  let isDragging = false;
  let dragStartPointerY = 0;
  let dragStartThumbY = 0;
  let lastRenderedY = -1;
  let lastRenderedH = -1;

  const updateThumbTransform = (): void => {
    if (maxScroll <= 0 || maxThumbY <= 0) {
      if (lastRenderedY !== 0) {
        thumb.style.transform = 'translate3d(0, 0px, 0)';
        lastRenderedY = 0;
      }
      return;
    }

    const currentScroll = smootherInstance
      ? smootherInstance.scrollTop()
      : window.scrollY || document.documentElement.scrollTop || 0;
    const progress = Math.min(1, Math.max(0, currentScroll / maxScroll));
    const nextY = Math.round(progress * maxThumbY * 2) / 2;
    if (nextY !== lastRenderedY) {
      thumb.style.transform = `translate3d(0, ${nextY}px, 0)`;
      lastRenderedY = nextY;
    }
  };

  const endDrag = (): void => {
    if (!isDragging) return;
    isDragging = false;
    document.body.classList.remove('select-none');
    thumb.classList.remove('bg-stone-900/70');
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    syncScrollbarVisibility();
  };

  const syncScrollbarVisibility = (): void => {
    const canScroll = !coarseQuery.matches && maxScroll > 2 && activeLocks.size === 0;
    if (!canScroll) {
      isHovering = false;
      endDrag();
      track.classList.remove('pointer-events-auto', 'opacity-100');
      track.classList.add('pointer-events-none', 'opacity-0');
      return;
    }

    track.classList.remove('pointer-events-none');
    track.classList.add('pointer-events-auto');

    if (isHovering || isDragging) {
      track.classList.remove('opacity-0');
      track.classList.add('opacity-100');
    } else {
      track.classList.remove('opacity-100');
      track.classList.add('opacity-0');
    }
  };

  const measureScrollbarMetrics = (): void => {
    const viewportHeight = window.innerHeight;
    const docHeight = Math.max(
      document.documentElement.scrollHeight,
      document.body.scrollHeight
    );
    maxScroll = useScrollTrigger
      ? Math.max(0, ScrollTrigger.maxScroll(window))
      : Math.max(0, docHeight - viewportHeight);

    if (useScrollTrigger && maxScroll === 0 && docHeight > viewportHeight) {
      maxScroll = docHeight - viewportHeight;
    }

    const padY = 8;
    trackHeight = Math.max(0, track.clientHeight - padY);
    const totalRatio =
      viewportHeight + maxScroll > 0 ? viewportHeight / (viewportHeight + maxScroll) : 1;
    thumbHeight = Math.max(36, Math.min(trackHeight, Math.round(totalRatio * trackHeight)));
    maxThumbY = Math.max(0, trackHeight - thumbHeight);

    if (thumbHeight !== lastRenderedH) {
      thumb.style.height = `${thumbHeight}px`;
      lastRenderedH = thumbHeight;
    }

    syncScrollbarVisibility();
    updateThumbTransform();
  };

  const scrollToFraction = (fraction: number, smooth: boolean): void => {
    const clamped = Math.min(1, Math.max(0, fraction));
    const targetY = clamped * maxScroll;
    if (smootherInstance) {
      smootherInstance.scrollTo(targetY, smooth);
    } else {
      window.scrollTo({
        top: targetY,
        behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
      });
    }
  };

  function onWindowPointerMove(event: PointerEvent): void {
    if (!isDragging || maxThumbY <= 0) return;
    const deltaY = event.clientY - dragStartPointerY;
    const nextThumbY = Math.min(maxThumbY, Math.max(0, dragStartThumbY + deltaY));
    scrollToFraction(nextThumbY / maxThumbY, false);
  }

  track.addEventListener('mouseenter', () => {
    if (coarseQuery.matches || maxScroll <= 2 || activeLocks.size > 0) return;
    isHovering = true;
    syncScrollbarVisibility();
  });

  track.addEventListener('mouseleave', () => {
    isHovering = false;
    if (!isDragging) {
      syncScrollbarVisibility();
    }
  });

  track.addEventListener('pointerdown', (event: PointerEvent) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    if (coarseQuery.matches || maxScroll <= 2 || activeLocks.size > 0) return;

    event.preventDefault();
    const clickedThumb =
      event.target === thumb || (event.target instanceof Node && thumb.contains(event.target));

    if (clickedThumb) {
      dragStartPointerY = event.clientY;
      dragStartThumbY = lastRenderedY > 0 ? lastRenderedY : 0;
    } else {
      const trackRect = track.getBoundingClientRect();
      const clickRelY = event.clientY - trackRect.top - 4 - thumbHeight / 2;
      const targetThumbY = Math.min(maxThumbY, Math.max(0, clickRelY));
      dragStartPointerY = event.clientY;
      dragStartThumbY = targetThumbY;
      scrollToFraction(maxThumbY > 0 ? targetThumbY / maxThumbY : 0, !prefersReducedMotion());
    }

    isDragging = true;
    document.body.classList.add('select-none');
    thumb.classList.add('bg-stone-900/70');
    syncScrollbarVisibility();

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  });

  syncScrollbarHook = syncScrollbarVisibility;

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      measureScrollbarMetrics();
    });
    const contentEl = document.getElementById('smooth-content') || document.body;
    ro.observe(contentEl);
    ro.observe(document.documentElement);
  }

  if (typeof coarseQuery.addEventListener === 'function') {
    coarseQuery.addEventListener('change', syncScrollbarVisibility);
  }

  window.addEventListener('resize', measureScrollbarMetrics, { passive: true });

  if (useScrollTrigger) {
    ScrollTrigger.addEventListener('refresh', measureScrollbarMetrics);
    gsap.ticker.add(updateThumbTransform);
  } else {
    window.addEventListener('scroll', updateThumbTransform, { passive: true });
  }

  measureScrollbarMetrics();
}

export async function initMotion(): Promise<void> {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  sweepProgressiveImages();

  const api = createMotionApi();
  window.__siteMotion = api;
  initSmoothAnchorLinks(api);

  if (prefersReducedMotion()) {
    initReducedMotionTocObserver();
    initFloatingCtaController(false);
    initCustomOverlayScrollbar(false);
    return;
  }

  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
  document.documentElement.classList.add('js-motion-ready');

  const wrapperEl = document.getElementById('smooth-wrapper');
  const contentEl = document.getElementById('smooth-content');

  // Disable parallax speeds on mobile before ScrollSmoother parses data-speed
  if (!window.matchMedia('(min-width: 1024px)').matches) {
    document.querySelectorAll<HTMLElement>('[data-speed]').forEach((el) => {
      const speed = el.getAttribute('data-speed');
      if (speed) {
        el.setAttribute('data-desktop-speed', speed);
        el.removeAttribute('data-speed');
      }
    });
  }

  if (wrapperEl && contentEl) {
    smootherInstance = ScrollSmoother.create({
      wrapper: '#smooth-wrapper',
      content: '#smooth-content',
      smooth: 1.1,
      effects: true,
      smoothTouch: 0.1,
      ignoreMobileResize: true,
    });
    document.documentElement.classList.add('js-smoother-active');
  }

  setupScrollAnimations();
  initFloatingCtaController(true);
  initCustomOverlayScrollbar(true);

  // Refresh after web fonts & progressive images settle so page height never clips
  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    void document.fonts.ready.then(() => {
      api.refresh(true);
    });
  }

  window.addEventListener(
    'load',
    () => {
      sweepProgressiveImages();
      api.refresh(true);
      if (window.location.hash) {
        const hashTarget = findAnchorTarget(window.location.hash);
        if (hashTarget) {
          api.scrollTo(hashTarget, false, 'top 100px');
        }
      }
    },
    { once: true }
  );

  // Refresh if late lazy images decode and alter auto-aspect layouts
  document.addEventListener(
    'load',
    (event: Event) => {
      if (event.target instanceof HTMLImageElement) {
        api.refresh(true);
      }
    },
    true
  );
}
