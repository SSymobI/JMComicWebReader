import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeToggle from '@/components/ThemeToggle.vue';
import { useTheme } from '@/composables/useTheme';

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: key => values.get(key) ?? null,
    key: index => [
      ...values.keys(),
    ][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createStorage());
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
  useTheme().setTheme('light');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('themeToggle', () => {
  it('exposes switch semantics and toggles the theme', async () => {
    const wrapper = mount(ThemeToggle);
    const button = wrapper.get('button');
    expect(button.attributes('role')).toBe('switch');
    expect(button.attributes('aria-label')).toBe('黑暗模式');
    expect(button.attributes('aria-checked')).toBe('false');
    expect(button.find('.theme-toggle__icon--sun').exists()).toBe(true);
    expect(button.find('.theme-toggle__icon--moon').exists()).toBe(false);

    await button.trigger('click');
    expect(button.attributes('aria-checked')).toBe('true');
    expect(button.find('.theme-toggle__icon--moon').exists()).toBe(true);
    expect(button.find('.theme-toggle__icon--sun').exists()).toBe(false);
    expect(globalThis.localStorage.getItem('jm-theme:v1')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('reflects the dark state with a moon icon', () => {
    useTheme().setTheme('dark');
    const wrapper = mount(ThemeToggle);
    const button = wrapper.get('button');
    expect(button.attributes('aria-checked')).toBe('true');
    expect(button.find('.theme-toggle__icon--moon').exists()).toBe(true);
    expect(button.find('.theme-toggle__icon--sun').exists()).toBe(false);
  });
});
