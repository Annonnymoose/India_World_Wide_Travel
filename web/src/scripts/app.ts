import Alpine, { type AlpineMagic, type AlpineStoreRegistry } from 'alpinejs';
import { initLightboxes } from './lightbox';
import { initMotion } from './motion';

type DurationBucket = 'all' | 'day' | 'short' | 'classic' | 'grand';
type SortOption = 'featured' | 'days-asc' | 'days-desc';
type FormStatus = 'idle' | 'submitting' | 'success' | 'error' | 'no-key';

type AlpineComponent<T extends object> = T & ThisType<T & AlpineMagic>;

export interface CustomSelectOptionItem {
  value: string;
  label: string;
  badge?: string;
  disabled?: boolean;
}

export interface CustomSelectData {
  selectId: string;
  selectName: string;
  options: CustomSelectOptionItem[];
  selectedValue: string;
  placeholder: string;
  required: boolean;
  requiredMsg: string;
  searchable: boolean;
  modelName: string;
  open: boolean;
  openUpward: boolean;
  searchQuery: string;
  activeIndex: number;
  validationError: string;
  typeAheadBuffer: string;
  typeAheadTimer: number | null;
  init(): void;
  readonly filteredOptions: CustomSelectOptionItem[];
  readonly selectedLabel: string;
  toggleMenu(): void;
  openMenu(): void;
  closeMenu(restoreFocus?: boolean): void;
  selectOption(opt: CustomSelectOptionItem): void;
  onSearchInput(): void;
  moveActive(delta: number): void;
  moveActiveToEdge(edge: 'start' | 'end'): void;
  scrollActiveIntoView(): void;
  handleKeydown(event: KeyboardEvent): void;
  validate(): boolean;
}

export interface TourCardItem {
  el: HTMLElement;
  searchText: string;
  days: number | null;
  originalIndex: number;
}

export interface TourFilterData {
  searchQuery: string;
  durationBucket: DurationBucket;
  sortBy: SortOption;
  totalCount: number;
  visibleCount: number;
  isFiltering: boolean;
  filterTimer: number | null;
  cards: TourCardItem[];
  init(): void;
  applyFilters(withSkeleton?: boolean): void;
  resetFilters(): void;
}

export interface FaqRowItem {
  el: HTMLElement;
  idx: number;
  category: string;
  searchText: string;
}

export interface FaqExplorerData {
  searchQuery: string;
  activeCategory: string;
  openIndices: number[];
  totalCount: number;
  visibleCount: number;
  items: FaqRowItem[];
  init(): void;
  isOpen(idx: number): boolean;
  toggle(idx: number): void;
  expandAll(): void;
  collapseAll(): void;
  applyFilters(): void;
  resetFilters(): void;
}

export interface BlogCardItem {
  el: HTMLElement;
  guideType: string;
  searchText: string;
  originalIndex: number;
}

export interface BlogExplorerData {
  searchQuery: string;
  activeType: string;
  pageSize: number;
  visibleLimit: number;
  totalCount: number;
  filteredCount: number;
  shownCount: number;
  isFiltering: boolean;
  filterTimer: number | null;
  cards: BlogCardItem[];
  init(): void;
  readonly hasMore: boolean;
  applyFilters(withSkeleton?: boolean): void;
  loadMore(): void;
  resetFilters(): void;
}

export interface EnquiryFormData {
  name: string;
  email: string;
  country: string;
  phone: string;
  travelDates: string;
  adults: string;
  children: string;
  vehiclePreference: string;
  message: string;
  botcheck: boolean;
  status: FormStatus;
  accessKey: string;
  lang: 'en' | 'es';
  whatsappDigits: string;
  contactEmail: string;
  init(): void;
  readonly hasAccessKey: boolean;
  buildSummaryText(): string;
  readonly fallbackWhatsAppUrl: string;
  readonly fallbackMailtoUrl: string;
  resetStatus(): void;
  submitForm(): Promise<void>;
}

export interface ContactPageFormData {
  name: string;
  email: string;
  country: string;
  phone: string;
  travelDates: string;
  message: string;
  botcheck: boolean;
  status: FormStatus;
  accessKey: string;
  lang: 'en' | 'es';
  whatsappDigits: string;
  contactEmail: string;
  init(): void;
  readonly hasAccessKey: boolean;
  buildSummaryText(): string;
  readonly fallbackWhatsAppUrl: string;
  readonly fallbackMailtoUrl: string;
  submitForm(): Promise<void>;
}

export interface CustomTourFormData {
  arrivalPlace: string;
  travelDates: string;
  days: string;
  adults: string;
  children: string;
  hotelCategory: string;
  vehiclePreference: string;
  interests: string[];
  name: string;
  email: string;
  country: string;
  phone: string;
  message: string;
  botcheck: boolean;
  status: FormStatus;
  accessKey: string;
  lang: 'en' | 'es';
  whatsappDigits: string;
  contactEmail: string;
  init(): void;
  readonly hasAccessKey: boolean;
  buildSummaryText(): string;
  readonly fallbackWhatsAppUrl: string;
  readonly fallbackMailtoUrl: string;
  submitForm(): Promise<void>;
}

declare global {
  interface Window {
    Alpine: typeof Alpine;
    __iwwtAlpineStarted?: boolean;
    __iwwtEnquiryBound?: boolean;
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function resolveDurationBucket(days: number | null): Exclude<DurationBucket, 'all'> | null {
  if (days === null || Number.isNaN(days) || days <= 0) return null;
  if (days === 1) return 'day';
  if (days <= 5) return 'short';
  if (days <= 10) return 'classic';
  return 'grand';
}

function hasValidWeb3FormsKey(accessKey: string): boolean {
  return Boolean(accessKey && accessKey !== 'your_web3forms_access_key');
}

function makeWhatsAppFallback(whatsappDigits: string, summary: string): string {
  return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(summary)}`;
}

function makeMailtoFallback(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function submitToWeb3Forms(payload: Record<string, string>): Promise<boolean> {
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { success?: boolean };
    return Boolean(res.ok && json.success);
  } catch {
    return false;
  }
}

function readDatasetConfig(el: HTMLElement): {
  accessKey: string;
  lang: 'en' | 'es';
  whatsappDigits: string;
  contactEmail: string;
} {
  return {
    accessKey: (el.dataset.accessKey || '').trim(),
    lang: el.dataset.lang === 'es' ? 'es' : 'en',
    whatsappDigits: (el.dataset.whatsapp || '+91-9413901196').replace(/[^\d]/g, ''),
    contactEmail: (el.dataset.email || 'info@indiaworldwidetravel.com').trim(),
  };
}

function validateFormCustomSelects(containerEl: HTMLElement): boolean {
  const selects = Array.from(
    containerEl.querySelectorAll<HTMLElement>('[data-custom-select][data-required="true"]')
  );

  for (const selectEl of selects) {
    const hiddenInput = selectEl.querySelector<HTMLInputElement>('[data-custom-select-input]');
    if (!hiddenInput || !hiddenInput.value.trim()) {
      selectEl.dispatchEvent(new CustomEvent('custom-select-validate'));
      const trigger = selectEl.querySelector<HTMLElement>('[data-custom-select-trigger]');
      if (trigger) {
        trigger.focus();
      }
      window.__siteMotion?.scrollTo(selectEl, true, 'center center');
      return false;
    }
  }

  return true;
}

function registerAlpineState(): void {
  let lastFocusedElement: HTMLElement | null = null;

  const enquiryStore: AlpineStoreRegistry['enquiry'] = {
    isOpen: false,
    tourTitle: '',
    pageUrl: '',
    open(payload?: { tourTitle?: string; pageUrl?: string }): void {
      const defaultTitle =
        document.querySelector('main h1')?.textContent?.trim() ||
        document.title ||
        'Private India Tour';
      this.tourTitle = payload?.tourTitle?.trim() || defaultTitle;
      this.pageUrl = payload?.pageUrl?.trim() || window.location.href;

      lastFocusedElement =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.isOpen = true;
      document.body.style.overflow = 'hidden';
      window.__siteMotion?.pauseScroll('enquiry-modal');

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const firstField = document.querySelector<HTMLElement>('#enquiry-modal-name');
          firstField?.focus({ preventScroll: true });
        });
      });
    },
    close(): void {
      this.isOpen = false;
      if (!Alpine.store('planningDrawer').isOpen) {
        document.body.style.overflow = '';
      }
      window.__siteMotion?.resumeScroll('enquiry-modal');
      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus({ preventScroll: true });
      }
      lastFocusedElement = null;
    },
  };

  Alpine.store('enquiry', enquiryStore);

  let lastDrawerFocusElement: HTMLElement | null = null;

  const planningDrawerStore: AlpineStoreRegistry['planningDrawer'] = {
    isOpen: false,
    open(): void {
      lastDrawerFocusElement =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.isOpen = true;
      document.body.style.overflow = 'hidden';
      window.__siteMotion?.pauseScroll('planning-drawer');
      window.requestAnimationFrame(() => {
        const closeBtn = document.querySelector<HTMLElement>('#planning-drawer-close');
        closeBtn?.focus({ preventScroll: true });
      });
    },
    close(): void {
      this.isOpen = false;
      if (!Alpine.store('enquiry').isOpen) {
        document.body.style.overflow = '';
      }
      window.__siteMotion?.resumeScroll('planning-drawer');
      if (lastDrawerFocusElement && typeof lastDrawerFocusElement.focus === 'function') {
        lastDrawerFocusElement.focus({ preventScroll: true });
      }
      lastDrawerFocusElement = null;
    },
  };

  Alpine.store('planningDrawer', planningDrawerStore);

  Alpine.data<CustomSelectData>(
    'customSelect',
    (): AlpineComponent<CustomSelectData> => ({
      selectId: '',
      selectName: '',
      options: [],
      selectedValue: '',
      placeholder: '',
      required: false,
      requiredMsg: 'Please select an option.',
      searchable: false,
      modelName: '',
      open: false,
      openUpward: false,
      searchQuery: '',
      activeIndex: -1,
      validationError: '',
      typeAheadBuffer: '',
      typeAheadTimer: null,

      init(): void {
        const el = this.$el;
        this.selectId = el.dataset.selectId || '';
        this.selectName = el.dataset.selectName || '';
        this.placeholder = el.dataset.placeholder || '';
        this.required = el.dataset.required === 'true';
        this.requiredMsg = el.dataset.requiredMsg || 'Please select an option.';
        this.searchable = el.dataset.searchable === 'true';
        this.modelName = (el.dataset.model || '').trim();

        try {
          const parsed = JSON.parse(el.dataset.options || '[]') as CustomSelectOptionItem[];
          this.options = Array.isArray(parsed) ? parsed : [];
        } catch {
          this.options = [];
        }

        const initial = el.dataset.initialValue ?? '';
        if (this.modelName && this.modelName in this.$data) {
          const boundVal = this.$data[this.modelName];
          this.selectedValue = typeof boundVal === 'string' ? boundVal : initial;
          this.$watch(this.modelName, (nextVal: unknown) => {
            const strVal = typeof nextVal === 'string' ? nextVal : '';
            if (strVal !== this.selectedValue) {
              this.selectedValue = strVal;
              if (strVal.trim()) {
                this.validationError = '';
              }
            }
          });
        } else {
          this.selectedValue = initial;
        }
      },

      get filteredOptions(): CustomSelectOptionItem[] {
        const q = this.searchQuery.trim().toLowerCase();
        if (!this.searchable || !q) {
          return this.options;
        }
        return this.options.filter(
          (opt: CustomSelectOptionItem) =>
            opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
        );
      },

      get selectedLabel(): string {
        const match = this.options.find(
          (opt: CustomSelectOptionItem) => opt.value === this.selectedValue
        );
        return match ? match.label : '';
      },

      toggleMenu(): void {
        if (this.open) {
          this.closeMenu(false);
        } else {
          this.openMenu();
        }
      },

      openMenu(): void {
        const trigger = this.$el.querySelector<HTMLElement>('[data-custom-select-trigger]');
        if (trigger) {
          const rect = trigger.getBoundingClientRect();
          const spaceBelow = window.innerHeight - rect.bottom;
          const spaceAbove = rect.top;
          this.openUpward = spaceBelow < 260 && spaceAbove > spaceBelow;
        }

        this.open = true;
        this.searchQuery = '';
        const list = this.filteredOptions;
        const selectedIdx = list.findIndex(
          (opt: CustomSelectOptionItem) => !opt.disabled && opt.value === this.selectedValue
        );
        const firstEnabledIdx = list.findIndex((opt: CustomSelectOptionItem) => !opt.disabled);
        this.activeIndex = selectedIdx >= 0 ? selectedIdx : firstEnabledIdx;

        this.$nextTick(() => {
          if (this.searchable) {
            const searchInput = this.$el.querySelector<HTMLInputElement>('[data-custom-select-search]');
            searchInput?.focus();
          }
          this.scrollActiveIntoView();
        });
      },

      closeMenu(restoreFocus = false): void {
        if (!this.open) return;
        this.open = false;
        this.searchQuery = '';
        this.activeIndex = -1;
        if (restoreFocus) {
          const trigger = this.$el.querySelector<HTMLElement>('[data-custom-select-trigger]');
          trigger?.focus();
        }
      },

      selectOption(opt: CustomSelectOptionItem): void {
        if (opt.disabled) return;
        this.selectedValue = opt.value;
        this.validationError = '';

        if (this.modelName && this.modelName in this.$data) {
          this.$data[this.modelName] = opt.value;
        }

        const hiddenInput = this.$el.querySelector<HTMLInputElement>('[data-custom-select-input]');
        if (hiddenInput) {
          hiddenInput.value = opt.value;
          hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        }

        this.$dispatch('custom-select-change', {
          id: this.selectId,
          name: this.selectName,
          value: opt.value,
        });

        this.closeMenu(true);
      },

      onSearchInput(): void {
        const list = this.filteredOptions;
        this.activeIndex = list.findIndex((opt: CustomSelectOptionItem) => !opt.disabled);
      },

      moveActive(delta: number): void {
        const list = this.filteredOptions;
        if (list.length === 0) return;

        let idx = this.activeIndex;
        for (let step = 0; step < list.length; step++) {
          idx = (idx + delta + list.length) % list.length;
          if (!list[idx]?.disabled) {
            this.activeIndex = idx;
            this.scrollActiveIntoView();
            return;
          }
        }
      },

      moveActiveToEdge(edge: 'start' | 'end'): void {
        const list = this.filteredOptions;
        if (list.length === 0) return;

        if (edge === 'start') {
          const idx = list.findIndex((opt: CustomSelectOptionItem) => !opt.disabled);
          if (idx >= 0) {
            this.activeIndex = idx;
            this.scrollActiveIntoView();
          }
        } else {
          for (let i = list.length - 1; i >= 0; i--) {
            if (!list[i]?.disabled) {
              this.activeIndex = i;
              this.scrollActiveIntoView();
              break;
            }
          }
        }
      },

      scrollActiveIntoView(): void {
        if (this.activeIndex < 0) return;
        this.$nextTick(() => {
          const optionEl = document.getElementById(`${this.selectId}-opt-${this.activeIndex}`);
          if (optionEl) {
            optionEl.scrollIntoView({ block: 'nearest' });
          }
        });
      },

      handleKeydown(event: KeyboardEvent): void {
        const target = event.target;
        const inSearch =
          target instanceof HTMLInputElement && target.hasAttribute('data-custom-select-search');

        if (!this.open) {
          if (
            event.key === 'ArrowDown' ||
            event.key === 'ArrowUp' ||
            event.key === 'Enter' ||
            event.key === ' '
          ) {
            event.preventDefault();
            this.openMenu();
            return;
          }
          if (
            event.key.length === 1 &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey
          ) {
            this.openMenu();
          }
        }

        if (!this.open) return;

        if (event.key === 'Escape') {
          event.preventDefault();
          this.closeMenu(true);
          return;
        }

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          this.moveActive(1);
          return;
        }

        if (event.key === 'ArrowUp') {
          event.preventDefault();
          this.moveActive(-1);
          return;
        }

        if (event.key === 'Home' && !inSearch) {
          event.preventDefault();
          this.moveActiveToEdge('start');
          return;
        }

        if (event.key === 'End' && !inSearch) {
          event.preventDefault();
          this.moveActiveToEdge('end');
          return;
        }

        if (event.key === 'Enter' || (event.key === ' ' && !inSearch)) {
          event.preventDefault();
          const chosen = this.filteredOptions[this.activeIndex];
          if (chosen && !chosen.disabled) {
            this.selectOption(chosen);
          }
          return;
        }

        if (event.key === 'Tab') {
          this.closeMenu(false);
          return;
        }

        if (
          !inSearch &&
          event.key.length === 1 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          if (this.typeAheadTimer !== null) {
            window.clearTimeout(this.typeAheadTimer);
          }
          this.typeAheadBuffer += event.key.toLowerCase();
          this.typeAheadTimer = window.setTimeout(() => {
            this.typeAheadBuffer = '';
            this.typeAheadTimer = null;
          }, 550);

          const list = this.filteredOptions;
          const startFrom = Math.max(0, this.activeIndex + 1);
          const orderedIndices = [
            ...Array.from({ length: list.length - startFrom }, (_, i) => startFrom + i),
            ...Array.from({ length: startFrom }, (_, i) => i),
          ];
          const matchIdx = orderedIndices.find((idx) => {
            const opt = list[idx];
            return opt && !opt.disabled && opt.label.toLowerCase().startsWith(this.typeAheadBuffer);
          });
          if (matchIdx !== undefined) {
            this.activeIndex = matchIdx;
            this.scrollActiveIntoView();
          }
        }
      },

      validate(): boolean {
        if (this.required && !this.selectedValue.trim()) {
          this.validationError = this.requiredMsg;
          return false;
        }
        this.validationError = '';
        return true;
      },
    })
  );

  Alpine.data<TourFilterData>(
    'categoryFilter',
    (): AlpineComponent<TourFilterData> => ({
      searchQuery: '',
      durationBucket: 'all',
      sortBy: 'featured',
      totalCount: 0,
      visibleCount: 0,
      isFiltering: false,
      filterTimer: null,
      cards: [],

      init(): void {
        const rootEl = this.$el;
        const cardEls = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-tour-card]'));

        this.cards = cardEls.map((el: HTMLElement, idx: number): TourCardItem => {
          const rawDays = Number(el.dataset.days || '');
          return {
            el,
            searchText: (el.dataset.search || '').toLowerCase(),
            days: Number.isFinite(rawDays) && rawDays > 0 ? rawDays : null,
            originalIndex: idx,
          };
        });

        this.totalCount = this.cards.length;
        this.applyFilters(false);
      },

      applyFilters(withSkeleton = true): void {
        const runFilter = (): void => {
          const q = this.searchQuery.trim().toLowerCase();
          const bucket = this.durationBucket;

          const matched: TourCardItem[] = this.cards.filter((item: TourCardItem): boolean => {
            const matchesQuery = q.length === 0 || item.searchText.includes(q);
            const itemBucket = resolveDurationBucket(item.days);
            const matchesBucket = bucket === 'all' || itemBucket === bucket;
            return matchesQuery && matchesBucket;
          });

          const matchedSet = new Set<TourCardItem>(matched);
          const sorted: TourCardItem[] = [...matched].sort(
            (a: TourCardItem, b: TourCardItem): number => {
              if (this.sortBy === 'days-asc') {
                return (a.days ?? 999) - (b.days ?? 999) || a.originalIndex - b.originalIndex;
              }
              if (this.sortBy === 'days-desc') {
                return (b.days ?? -1) - (a.days ?? -1) || a.originalIndex - b.originalIndex;
              }
              return a.originalIndex - b.originalIndex;
            }
          );

          const orderMap = new Map<HTMLElement, number>();
          sorted.forEach((item: TourCardItem, idx: number): void => {
            orderMap.set(item.el, idx);
          });

          for (const item of this.cards) {
            if (matchedSet.has(item)) {
              item.el.classList.remove('hidden');
              item.el.style.order = String(orderMap.get(item.el) ?? item.originalIndex);
            } else {
              item.el.classList.add('hidden');
            }
          }

          this.visibleCount = matched.length;
          this.$nextTick(() => {
            window.__siteMotion?.refresh();
          });
        };

        if (this.filterTimer !== null) {
          window.clearTimeout(this.filterTimer);
          this.filterTimer = null;
        }

        if (withSkeleton && !prefersReducedMotion() && this.cards.length > 0) {
          this.isFiltering = true;
          runFilter();
          this.filterTimer = window.setTimeout(() => {
            this.isFiltering = false;
            this.filterTimer = null;
            this.$nextTick(() => {
              window.__siteMotion?.refresh();
            });
          }, 160);
        } else {
          this.isFiltering = false;
          runFilter();
        }
      },

      resetFilters(): void {
        this.searchQuery = '';
        this.durationBucket = 'all';
        this.sortBy = 'featured';
        this.applyFilters(true);
      },
    })
  );

  Alpine.data<FaqExplorerData>(
    'faqExplorer',
    (): AlpineComponent<FaqExplorerData> => ({
      searchQuery: '',
      activeCategory: 'all',
      openIndices: [0],
      totalCount: 0,
      visibleCount: 0,
      items: [],

      init(): void {
        const rootEl = this.$el;
        const rows = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-faq-item]'));
        this.items = rows.map((el: HTMLElement, idx: number): FaqRowItem => ({
          el,
          idx: Number(el.dataset.faqIdx ?? idx),
          category: (el.dataset.category || 'booking').toLowerCase(),
          searchText: (el.dataset.search || '').toLowerCase(),
        }));
        this.totalCount = this.items.length;
        this.applyFilters();
      },

      isOpen(idx: number): boolean {
        return this.openIndices.includes(idx);
      },

      toggle(idx: number): void {
        if (this.isOpen(idx)) {
          this.openIndices = this.openIndices.filter((item: number): boolean => item !== idx);
        } else {
          this.openIndices = [...this.openIndices, idx];
        }
        this.$nextTick(() => {
          window.__siteMotion?.refresh();
        });
      },

      expandAll(): void {
        this.openIndices = this.items
          .filter((item: FaqRowItem): boolean => !item.el.classList.contains('hidden'))
          .map((item: FaqRowItem): number => item.idx);
        this.$nextTick(() => {
          window.__siteMotion?.refresh();
        });
      },

      collapseAll(): void {
        this.openIndices = [];
        this.$nextTick(() => {
          window.__siteMotion?.refresh();
        });
      },

      applyFilters(): void {
        const q = this.searchQuery.trim().toLowerCase();
        const cat = this.activeCategory;
        let count = 0;

        for (const item of this.items) {
          const matchesQuery = q.length === 0 || item.searchText.includes(q);
          const matchesCat = cat === 'all' || item.category === cat;
          const visible = matchesQuery && matchesCat;
          item.el.classList.toggle('hidden', !visible);
          if (visible) count += 1;
        }

        this.visibleCount = count;
        this.$nextTick(() => {
          window.__siteMotion?.refresh();
        });
      },

      resetFilters(): void {
        this.searchQuery = '';
        this.activeCategory = 'all';
        this.applyFilters();
      },
    })
  );

  Alpine.data<BlogExplorerData>(
    'blogExplorer',
    (): AlpineComponent<BlogExplorerData> => ({
      searchQuery: '',
      activeType: 'all',
      pageSize: 18,
      visibleLimit: 18,
      totalCount: 0,
      filteredCount: 0,
      shownCount: 0,
      isFiltering: false,
      filterTimer: null,
      cards: [],

      init(): void {
        const rootEl = this.$el;
        const els = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-guide-card]'));
        this.cards = els.map((el: HTMLElement, idx: number): BlogCardItem => ({
          el,
          guideType: (el.dataset.guideType || 'planning').toLowerCase(),
          searchText: (el.dataset.search || '').toLowerCase(),
          originalIndex: idx,
        }));
        this.totalCount = this.cards.length;
        this.applyFilters(false);
      },

      get hasMore(): boolean {
        return this.shownCount < this.filteredCount;
      },

      applyFilters(withSkeleton = true): void {
        const runFilter = (): void => {
          const q = this.searchQuery.trim().toLowerCase();
          const type = this.activeType;

          const matched = this.cards.filter((item: BlogCardItem): boolean => {
            const matchesQuery = q.length === 0 || item.searchText.includes(q);
            const matchesType = type === 'all' || item.guideType === type;
            return matchesQuery && matchesType;
          });

          const matchedSet = new Set<BlogCardItem>(matched.slice(0, this.visibleLimit));

          for (const item of this.cards) {
            item.el.classList.toggle('hidden', !matchedSet.has(item));
          }

          this.filteredCount = matched.length;
          this.shownCount = matchedSet.size;
          this.$nextTick(() => {
            window.__siteMotion?.refresh();
          });
        };

        if (this.filterTimer !== null) {
          window.clearTimeout(this.filterTimer);
          this.filterTimer = null;
        }

        if (withSkeleton && !prefersReducedMotion() && this.cards.length > 0) {
          this.isFiltering = true;
          runFilter();
          this.filterTimer = window.setTimeout(() => {
            this.isFiltering = false;
            this.filterTimer = null;
            this.$nextTick(() => {
              window.__siteMotion?.refresh();
            });
          }, 160);
        } else {
          this.isFiltering = false;
          runFilter();
        }
      },

      loadMore(): void {
        this.visibleLimit += this.pageSize;
        this.applyFilters(false);
      },

      resetFilters(): void {
        this.searchQuery = '';
        this.activeType = 'all';
        this.visibleLimit = this.pageSize;
        this.applyFilters(true);
      },
    })
  );

  Alpine.data<EnquiryFormData>(
    'enquiryForm',
    (): AlpineComponent<EnquiryFormData> => ({
      name: '',
      email: '',
      country: '',
      phone: '',
      travelDates: '',
      adults: '2',
      children: '0',
      vehiclePreference: '',
      message: '',
      botcheck: false,
      status: 'idle',
      accessKey: '',
      lang: 'en',
      whatsappDigits: '919413901196',
      contactEmail: 'info@indiaworldwidetravel.com',

      init(): void {
        const cfg = readDatasetConfig(this.$el);
        this.accessKey = cfg.accessKey;
        this.lang = cfg.lang;
        this.whatsappDigits = cfg.whatsappDigits;
        this.contactEmail = cfg.contactEmail;
      },

      get hasAccessKey(): boolean {
        return hasValidWeb3FormsKey(this.accessKey);
      },

      buildSummaryText(): string {
        const store = Alpine.store('enquiry');
        const tourContext =
          store?.tourTitle || (this.lang === 'es' ? 'Viaje privado a India' : 'Private India Tour');
        const lines = [
          `${this.lang === 'es' ? 'Consulta' : 'Enquiry'}: ${tourContext}`,
          this.name ? `${this.lang === 'es' ? 'Nombre' : 'Name'}: ${this.name}` : '',
          this.email ? `Email: ${this.email}` : '',
          this.country ? `${this.lang === 'es' ? 'País' : 'Country'}: ${this.country}` : '',
          this.phone ? `WhatsApp/Tel: ${this.phone}` : '',
          this.travelDates
            ? `${this.lang === 'es' ? 'Fechas' : 'Dates'}: ${this.travelDates}`
            : '',
          `${this.lang === 'es' ? 'Grupo' : 'Group'}: ${this.adults} ${this.lang === 'es' ? 'adultos' : 'adults'}, ${this.children} ${this.lang === 'es' ? 'niños' : 'children'}`,
          this.vehiclePreference
            ? `${this.lang === 'es' ? 'Vehículo' : 'Vehicle'}: ${this.vehiclePreference}`
            : '',
          this.message ? `${this.lang === 'es' ? 'Notas' : 'Notes'}: ${this.message}` : '',
        ].filter(Boolean);
        return lines.join('\n');
      },

      get fallbackWhatsAppUrl(): string {
        return makeWhatsAppFallback(this.whatsappDigits, this.buildSummaryText());
      },

      get fallbackMailtoUrl(): string {
        const store = Alpine.store('enquiry');
        const subject = `${this.lang === 'es' ? 'Solicitud de viaje' : 'Tour Enquiry'}: ${store?.tourTitle || 'India World Wide Travel'}`;
        return makeMailtoFallback(this.contactEmail, subject, this.buildSummaryText());
      },

      resetStatus(): void {
        this.status = 'idle';
      },

      async submitForm(): Promise<void> {
        if (!validateFormCustomSelects(this.$el)) {
          return;
        }
        if (this.botcheck) {
          this.status = 'success';
          return;
        }
        if (!this.hasAccessKey) {
          this.status = 'no-key';
          return;
        }

        const store = Alpine.store('enquiry');
        this.status = 'submitting';

        const ok = await submitToWeb3Forms({
          access_key: this.accessKey,
          subject: `[${this.lang.toUpperCase()}] Tour Enquiry: ${store?.tourTitle || 'India World Wide Travel'}`,
          from_name: 'India World Wide Travel Website',
          name: this.name,
          email: this.email,
          country: this.country,
          phone: this.phone,
          travel_dates: this.travelDates,
          adults: this.adults,
          children: this.children,
          vehicle_preference: this.vehiclePreference,
          message: this.message,
          tour_or_page: store?.tourTitle || '',
          page_url: store?.pageUrl || window.location.href,
          locale: this.lang,
          botcheck: '',
        });

        if (ok) {
          this.status = 'success';
          this.name = '';
          this.email = '';
          this.country = '';
          this.phone = '';
          this.travelDates = '';
          this.adults = '2';
          this.children = '0';
          this.vehiclePreference = '';
          this.message = '';
        } else {
          this.status = 'error';
        }
      },
    })
  );

  Alpine.data<ContactPageFormData>(
    'contactPageForm',
    (): AlpineComponent<ContactPageFormData> => ({
      name: '',
      email: '',
      country: '',
      phone: '',
      travelDates: '',
      message: '',
      botcheck: false,
      status: 'idle',
      accessKey: '',
      lang: 'en',
      whatsappDigits: '919413901196',
      contactEmail: 'info@indiaworldwidetravel.com',

      init(): void {
        const cfg = readDatasetConfig(this.$el);
        this.accessKey = cfg.accessKey;
        this.lang = cfg.lang;
        this.whatsappDigits = cfg.whatsappDigits;
        this.contactEmail = cfg.contactEmail;
      },

      get hasAccessKey(): boolean {
        return hasValidWeb3FormsKey(this.accessKey);
      },

      buildSummaryText(): string {
        const lines = [
          this.lang === 'es' ? 'Consulta desde Contacto' : 'Contact Page Enquiry',
          this.name ? `${this.lang === 'es' ? 'Nombre' : 'Name'}: ${this.name}` : '',
          this.email ? `Email: ${this.email}` : '',
          this.country ? `${this.lang === 'es' ? 'País' : 'Country'}: ${this.country}` : '',
          this.phone ? `WhatsApp/Tel: ${this.phone}` : '',
          this.travelDates
            ? `${this.lang === 'es' ? 'Fechas' : 'Dates'}: ${this.travelDates}`
            : '',
          this.message ? `${this.lang === 'es' ? 'Mensaje' : 'Message'}: ${this.message}` : '',
        ].filter(Boolean);
        return lines.join('\n');
      },

      get fallbackWhatsAppUrl(): string {
        return makeWhatsAppFallback(this.whatsappDigits, this.buildSummaryText());
      },

      get fallbackMailtoUrl(): string {
        const subject =
          this.lang === 'es'
            ? 'Mensaje desde Contacto — India World Wide Travel'
            : 'Website Contact Message — India World Wide Travel';
        return makeMailtoFallback(this.contactEmail, subject, this.buildSummaryText());
      },

      async submitForm(): Promise<void> {
        if (!validateFormCustomSelects(this.$el)) {
          return;
        }
        if (this.botcheck) {
          this.status = 'success';
          return;
        }
        if (!this.hasAccessKey) {
          this.status = 'no-key';
          return;
        }

        this.status = 'submitting';
        const ok = await submitToWeb3Forms({
          access_key: this.accessKey,
          subject: `[${this.lang.toUpperCase()}] Direct Contact Form: ${this.name || 'Guest'}`,
          from_name: 'India World Wide Travel Website',
          name: this.name,
          email: this.email,
          country: this.country,
          phone: this.phone,
          travel_dates: this.travelDates,
          message: this.message,
          tour_or_page: this.lang === 'es' ? 'Página de Contacto' : 'Contact Us Page',
          page_url: window.location.href,
          locale: this.lang,
          botcheck: '',
        });

        if (ok) {
          this.status = 'success';
          this.name = '';
          this.email = '';
          this.country = '';
          this.phone = '';
          this.travelDates = '';
          this.message = '';
        } else {
          this.status = 'error';
        }
      },
    })
  );

  Alpine.data<CustomTourFormData>(
    'customTourForm',
    (): AlpineComponent<CustomTourFormData> => ({
      arrivalPlace: '',
      travelDates: '',
      days: '7',
      adults: '2',
      children: '0',
      hotelCategory: '',
      vehiclePreference: '',
      interests: [],
      name: '',
      email: '',
      country: '',
      phone: '',
      message: '',
      botcheck: false,
      status: 'idle',
      accessKey: '',
      lang: 'en',
      whatsappDigits: '919413901196',
      contactEmail: 'info@indiaworldwidetravel.com',

      init(): void {
        const cfg = readDatasetConfig(this.$el);
        this.accessKey = cfg.accessKey;
        this.lang = cfg.lang;
        this.whatsappDigits = cfg.whatsappDigits;
        this.contactEmail = cfg.contactEmail;
      },

      get hasAccessKey(): boolean {
        return hasValidWeb3FormsKey(this.accessKey);
      },

      buildSummaryText(): string {
        const lines = [
          this.lang === 'es' ? 'Solicitud de Tour Personalizado' : 'Customized Tour Request',
          this.arrivalPlace
            ? `${this.lang === 'es' ? 'Llegada' : 'Arrival Place'}: ${this.arrivalPlace}`
            : '',
          this.travelDates
            ? `${this.lang === 'es' ? 'Fechas' : 'Travel Dates'}: ${this.travelDates}`
            : '',
          this.days ? `${this.lang === 'es' ? 'Días' : 'Days'}: ${this.days}` : '',
          `${this.lang === 'es' ? 'Viajeros' : 'Travelers'}: ${this.adults} ${this.lang === 'es' ? 'adultos' : 'adults'}, ${this.children} ${this.lang === 'es' ? 'niños' : 'children'}`,
          this.hotelCategory
            ? `${this.lang === 'es' ? 'Hotel' : 'Hotel Category'}: ${this.hotelCategory}`
            : '',
          this.vehiclePreference
            ? `${this.lang === 'es' ? 'Vehículo' : 'Vehicle'}: ${this.vehiclePreference}`
            : '',
          this.interests.length > 0
            ? `${this.lang === 'es' ? 'Intereses' : 'Interests'}: ${this.interests.join(', ')}`
            : '',
          this.name ? `${this.lang === 'es' ? 'Nombre' : 'Name'}: ${this.name}` : '',
          this.email ? `Email: ${this.email}` : '',
          this.country ? `${this.lang === 'es' ? 'País' : 'Country'}: ${this.country}` : '',
          this.phone ? `WhatsApp/Tel: ${this.phone}` : '',
          this.message ? `${this.lang === 'es' ? 'Notas' : 'Trip Notes'}: ${this.message}` : '',
        ].filter(Boolean);
        return lines.join('\n');
      },

      get fallbackWhatsAppUrl(): string {
        return makeWhatsAppFallback(this.whatsappDigits, this.buildSummaryText());
      },

      get fallbackMailtoUrl(): string {
        const subject =
          this.lang === 'es'
            ? 'Diseño de Tour Personalizado — India World Wide Travel'
            : 'Custom India Tour Planner Request';
        return makeMailtoFallback(this.contactEmail, subject, this.buildSummaryText());
      },

      async submitForm(): Promise<void> {
        if (!validateFormCustomSelects(this.$el)) {
          return;
        }
        if (this.botcheck) {
          this.status = 'success';
          return;
        }
        if (!this.hasAccessKey) {
          this.status = 'no-key';
          return;
        }

        this.status = 'submitting';
        const ok = await submitToWeb3Forms({
          access_key: this.accessKey,
          subject: `[${this.lang.toUpperCase()}] Custom Tour Planner: ${this.arrivalPlace || 'India'} (${this.days} days)`,
          from_name: 'India World Wide Travel Website',
          arrival_place: this.arrivalPlace,
          travel_dates: this.travelDates,
          days: this.days,
          adults: this.adults,
          children: this.children,
          hotel_category: this.hotelCategory,
          vehicle_preference: this.vehiclePreference,
          interests: this.interests.join(', '),
          name: this.name,
          email: this.email,
          country: this.country,
          phone: this.phone,
          message: this.message,
          tour_or_page:
            this.lang === 'es' ? 'Planificador de Tour Personalizado' : 'Customized Tour Planner',
          page_url: window.location.href,
          locale: this.lang,
          botcheck: '',
        });

        if (ok) {
          this.status = 'success';
          this.arrivalPlace = '';
          this.travelDates = '';
          this.days = '7';
          this.adults = '2';
          this.children = '0';
          this.hotelCategory = '';
          this.vehiclePreference = '';
          this.interests = [];
          this.name = '';
          this.email = '';
          this.country = '';
          this.phone = '';
          this.message = '';
        } else {
          this.status = 'error';
        }
      },
    })
  );
}

function registerGlobalEnquiryHandlers(): void {
  if (typeof window === 'undefined' || window.__iwwtEnquiryBound) return;
  window.__iwwtEnquiryBound = true;

  window.addEventListener('open-enquire-modal', (event: Event) => {
    const customEvent = event as CustomEvent<{
      context?: string;
      tourTitle?: string;
      pageUrl?: string;
    }>;
    const detail = customEvent.detail || {};
    const store = Alpine.store('enquiry');
    store?.open({
      tourTitle: detail.tourTitle || detail.context,
      pageUrl: detail.pageUrl,
    });
  });

  document.addEventListener('click', (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLElement>('[data-enquiry-trigger]');
    if (!trigger) return;

    event.preventDefault();
    window.dispatchEvent(
      new CustomEvent('open-enquire-modal', {
        detail: {
          tourTitle: trigger.dataset.enquiryTitle,
          pageUrl: trigger.dataset.enquiryUrl,
        },
      })
    );
  });
}

function boot(): void {
  if (!window.__iwwtAlpineStarted) {
    window.Alpine = Alpine;
    registerAlpineState();
    Alpine.start();
    window.__iwwtAlpineStarted = true;
  }

  registerGlobalEnquiryHandlers();
  void initMotion();
  void initLightboxes();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
