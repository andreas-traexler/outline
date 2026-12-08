import { describe, expect, it, vi } from 'vitest';
import type { ReactiveControllerHost } from 'lit';
import {
  THEME_STORAGE_KEY,
  ThemeController,
  ThemeStore,
  isThemeMode,
  resolveTheme,
  type ThemeStorage,
} from '../../src/state/theme-controller';

function createMemoryStorage(
  initial: Record<string, string> = {},
): ThemeStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function createHost(): ReactiveControllerHost {
  return {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

describe('resolveTheme', () => {
  it('resolves every mode and system-preference combination', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('recognizes only the three valid mode values', () => {
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('system')).toBe(true);
    expect(isThemeMode(null)).toBe(false);
    expect(isThemeMode('')).toBe(false);
    expect(isThemeMode('Dark')).toBe(false);
    expect(isThemeMode('auto')).toBe(false);
  });
});

describe('theme store fallbacks', () => {
  it('defaults to System for absent, empty, and invalid stored values', () => {
    expect(new ThemeStore(createMemoryStorage()).load()).toBe('system');
    expect(new ThemeStore(createMemoryStorage({ [THEME_STORAGE_KEY]: '' })).load()).toBe(
      'system',
    );
    expect(
      new ThemeStore(createMemoryStorage({ [THEME_STORAGE_KEY]: 'neon' })).load(),
    ).toBe('system');
  });

  it('loads a stored explicit mode', () => {
    for (const mode of ['light', 'dark', 'system'] as const) {
      expect(
        new ThemeStore(createMemoryStorage({ [THEME_STORAGE_KEY]: mode })).load(),
      ).toBe(mode);
    }
  });

  it('falls back to System for the session when a read throws, without surfacing an exception', () => {
    const getItem = vi.fn(() => {
      throw new Error('Storage blocked');
    });
    const setItem = vi.fn();
    const store = new ThemeStore({ getItem, setItem });

    expect(store.load()).toBe('system');
    expect(store.load()).toBe('system');
    expect(store.save('dark')).toBe(false);
    expect(getItem).toHaveBeenCalledTimes(1);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('falls back to System for the session when a write throws, without surfacing an exception', () => {
    const getItem = vi.fn((): string | null => 'light');
    const setItem = vi.fn(() => {
      throw new Error('Quota exceeded');
    });
    const store = new ThemeStore({ getItem, setItem });

    expect(store.save('dark')).toBe(false);
    expect(store.save('dark')).toBe(false);
    expect(store.load()).toBe('system');
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(getItem).not.toHaveBeenCalled();
  });
});

describe('theme store persistence', () => {
  it('round-trips explicit Light, Dark, and System choices', () => {
    for (const mode of ['light', 'dark', 'system'] as const) {
      const storage = createMemoryStorage();
      const writer = new ThemeStore(storage);
      expect(writer.save(mode)).toBe(true);
      expect(storage.data.get(THEME_STORAGE_KEY)).toBe(mode);
      expect(new ThemeStore(storage).load()).toBe(mode);
    }
  });
});

describe('theme controller', () => {
  it('loads the stored mode on connect and applies an explicit choice through the store', () => {
    const storage = createMemoryStorage({ [THEME_STORAGE_KEY]: 'dark' });
    const host = createHost();
    const controller = new ThemeController(host, { store: new ThemeStore(storage) });

    controller.hostConnected();
    expect(controller.mode).toBe('dark');
    expect(controller.resolvedTheme).toBe('dark');

    controller.setMode('light');
    expect(controller.mode).toBe('light');
    expect(controller.resolvedTheme).toBe('light');
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe('light');
    expect(host.requestUpdate).toHaveBeenCalled();
  });

  it('falls back to System for the session when writing the choice fails', () => {
    const host = createHost();
    const setItem = vi.fn(() => {
      throw new Error('Storage blocked');
    });
    const controller = new ThemeController(host, {
      store: new ThemeStore({ getItem: () => null, setItem }),
    });

    controller.hostConnected();
    expect(controller.mode).toBe('system');

    controller.setMode('dark');
    expect(controller.mode).toBe('system');
    expect(controller.resolvedTheme).toBe('light');
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(host.requestUpdate).toHaveBeenCalled();
  });
});
