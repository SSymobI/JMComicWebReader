import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { useMediaQuery } from '@/composables/useMediaQuery';

const Probe = defineComponent({
  setup() {
    const matches = useMediaQuery('(max-width: 1023px)');
    return () => h('span', { class: 'media-query-value' }, String(matches.value));
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useMediaQuery', () => {
  it('tracks media query changes and removes its listener on unmount', async () => {
    let matches = true;
    let listener: ((event: MediaQueryListEvent) => void) | null = null;
    const removeEventListener = vi.fn();
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return matches;
      },
      media: query,
      onchange: null,
      addEventListener: vi.fn((_type: string, callback: (event: MediaQueryListEvent) => void) => {
        listener = callback;
      }),
      removeEventListener,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));

    const wrapper = mount(Probe);
    await nextTick();
    expect(wrapper.get('.media-query-value').text()).toBe('true');

    matches = false;
    listener?.({
      matches: false,
    } as MediaQueryListEvent);
    await nextTick();
    expect(wrapper.get('.media-query-value').text()).toBe('false');

    wrapper.unmount();
    expect(removeEventListener).toHaveBeenCalledWith('change', listener);
  });

  it('falls back to false when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);
    const wrapper = mount(Probe);
    expect(wrapper.get('.media-query-value').text()).toBe('false');
    expect(() => wrapper.unmount()).not.toThrow();
  });
});
