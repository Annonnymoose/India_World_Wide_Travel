/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SANITY_PROJECT_ID: string;
  readonly PUBLIC_SANITY_DATASET: string;
  readonly PUBLIC_SANITY_API_VERSION?: string;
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
  }

  export interface AlpineMagic {
    $el: HTMLElement;
    $store: AlpineStoreRegistry;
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
