import type { ReactiveController, ReactiveControllerHost } from 'lit';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'outline-theme';

/**
 * Resolves a stored mode to the theme to render. `system` follows the OS or
 * browser color scheme; explicit modes win over it. Pure so tests need no DOM.
 */
export function resolveTheme(
  mode: ThemeMode,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return mode;
}

export function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** Minimal storage surface so tests can stub persistence without a DOM. */
export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createThemeStorage(): ThemeStorage {
  return {
    getItem: (key) => globalThis.localStorage.getItem(key),
    setItem: (key, value) => globalThis.localStorage.setItem(key, value),
  };
}

/**
 * Guarded access to the stored theme mode. Any storage failure (blocked
 * `localStorage`, quota error) marks the store unusable for the session, so
 * reads and writes fall back to System mode without surfacing exceptions.
 */
export class ThemeStore {
  private readonly storage: ThemeStorage;
  private failed = false;

  constructor(storage: ThemeStorage = createThemeStorage()) {
    this.storage = storage;
  }

  load(): ThemeMode {
    if (this.failed) {
      return 'system';
    }
    try {
      const stored = this.storage.getItem(THEME_STORAGE_KEY);
      return isThemeMode(stored) ? stored : 'system';
    } catch {
      this.failed = true;
      return 'system';
    }
  }

  save(mode: ThemeMode): boolean {
    if (this.failed) {
      return false;
    }
    try {
      this.storage.setItem(THEME_STORAGE_KEY, mode);
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }
}

export interface ThemeControllerOptions {
  store?: ThemeStore;
}

/**
 * Owns the theme mode: loads the stored choice, resolves the theme, applies it
 * to the document element, syncs the `theme-color` meta, and follows the system
 * color scheme live while in System mode. Mirrors the OutlineController pattern.
 */
export class ThemeController implements ReactiveController {
  mode: ThemeMode = 'system';

  private readonly host: ReactiveControllerHost;
  private readonly store: ThemeStore;
  private readonly mediaQuery: MediaQueryList | null;
  private readonly doc: Document | null;

  constructor(
    host: ReactiveControllerHost,
    { store }: ThemeControllerOptions = {},
  ) {
    this.host = host;
    this.store = store ?? new ThemeStore();
    this.doc = globalThis.document ?? null;
    this.mediaQuery =
      globalThis.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    host.addController(this);
  }

  hostConnected(): void {
    this.mode = this.store.load();
    this.apply();
    this.mediaQuery?.addEventListener('change', this.handleSystemChange);
  }

  hostDisconnected(): void {
    this.mediaQuery?.removeEventListener('change', this.handleSystemChange);
  }

  systemPrefersDark(): boolean {
    return this.mediaQuery?.matches ?? false;
  }

  get resolvedTheme(): ResolvedTheme {
    return resolveTheme(this.mode, this.systemPrefersDark());
  }

  setMode(mode: ThemeMode): void {
    // A failed write means the choice cannot persist; System takes over for
    // the session so the rendered theme keeps following the system scheme.
    this.mode = this.store.save(mode) ? mode : 'system';
    this.apply();
    this.host.requestUpdate();
  }

  private readonly handleSystemChange = (event: MediaQueryListEvent): void => {
    if (this.mode !== 'system' || event.media !== '(prefers-color-scheme: dark)') {
      return;
    }
    this.apply();
    this.host.requestUpdate();
  };

  private apply(): void {
    if (!this.doc) {
      return;
    }
    const theme = this.resolvedTheme;
    this.doc.documentElement.dataset.theme = theme;
    const meta = this.doc.querySelector<HTMLMetaElement>(
      "meta[name='theme-color']:not([media])",
    );
    if (meta) {
      meta.content = getComputedStyle(this.doc.documentElement)
        .getPropertyValue('--page-background')
        .trim();
    }
  }
}
