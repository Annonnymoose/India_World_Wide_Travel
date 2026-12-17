/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SANITY_PROJECT_ID: string;
  readonly PUBLIC_SANITY_DATASET: string;
  readonly PUBLIC_SANITY_API_VERSION?: string;
  readonly PUBLIC_SANITY_TOKEN?: string;
  readonly SANITY_API_READ_TOKEN?: string;
  readonly SANITY_READ_TOKEN?: string;
  readonly SANITY_VIEWER_TOKEN?: string;
  readonly SANITY_DEV_NOCACHE?: string;
  readonly SANITY_DEV_CACHE_TTL_MS?: string;
  readonly PUBLIC_WEB3FORMS_ACCESS_KEY?: string;
  readonly PUBLIC_WEB3FORMS_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module 'alpinejs' {
  export interface AlpineStoreRegistry {
    enquiry: {
      isOpen: boolean;
      tourTitle: string;
      pageUrl: string;
      open: (payload?: { tourTitle?: string; pageUrl?: string }) => void;
      close: () => void;
    };
    planningDrawer: {
      isOpen: boolean;
      open: () => void;
      close: () => void;
    };
  }

  export interface AlpineMagic {
    $el: HTMLElement;
    $store: AlpineStoreRegistry;
    $data: Record<string, unknown>;
    $watch: (property: string, callback: (value: unknown, oldValue: unknown) => void) => void;
    $nextTick: (callback: () => void) => void;
    $dispatch: (event: string, detail?: unknown) => void;
  }

  export interface Alpine {
    store: {
      <K extends keyof AlpineStoreRegistry>(name: K, value: AlpineStoreRegistry[K]): void;
      <K extends keyof AlpineStoreRegistry>(name: K): AlpineStoreRegistry[K];
      (name: string, value: unknown): void;
      (name: string): unknown;
    };
    data: <T extends object>(
      name: string,
      callback: (...args: never[]) => T & ThisType<T & AlpineMagic>
    ) => void;
    start: () => void;
  }

  const AlpineDefault: Alpine;
  export default AlpineDefault;
}
