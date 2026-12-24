import type { LoadedImagePage } from '@/lib/image/loadImagePage';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import ReaderPage from '@/components/ReaderPage.vue';

const mocks = vi.hoisted(() => ({
  loadImagePage: vi.fn(),
}));

vi.mock('@/lib/image/loadImagePage', () => ({
  loadImagePage: mocks.loadImagePage,
}));

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  readonly observed: Element[] = [];
  disconnectCount = 0;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {
    this.disconnectCount += 1;
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  trigger(isIntersecting = true): void {
    this.callback(
      [
        { isIntersecting } as IntersectionObserverEntry,
      ],
      this as unknown as IntersectionObserver,
    );
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function pageProps() {
  return {
    pageNumber: 1,
    photoId: '413446',
    filename: '00001.webp',
    scrambleId: 220980,
    hosts: [
      'img1.example.com',
      'img2.example.com',
      'img3.example.com',
      'img4.example.com',
    ],
  };
}

function imageResult(src = 'blob:image'): LoadedImagePage {
  return {
    kind: 'image',
    num: 0,
    src,
    dispose: vi.fn(),
  };
}

beforeEach(() => {
  mocks.loadImagePage.mockReset();
  MockIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readerPage', () => {
  it('waits for intersection before loading and disconnects the observer', async () => {
    mocks.loadImagePage.mockResolvedValue(imageResult());
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    const observer = MockIntersectionObserver.instances[0]!;

    expect(observer.options?.rootMargin).toBe('800px 0px');
    expect(observer.observed).toEqual([wrapper.element]);
    expect(wrapper.get('.reader-page__placeholder').text()).toContain('第 1 页');
    expect(mocks.loadImagePage).not.toHaveBeenCalled();

    observer.trigger(false);
    await flushPromises();
    expect(mocks.loadImagePage).not.toHaveBeenCalled();

    observer.trigger(true);
    await flushPromises();
    expect(mocks.loadImagePage).toHaveBeenCalledWith({
      photoId: '413446',
      filename: '00001.webp',
      scrambleId: 220980,
      hosts: [
        'img1.example.com',
        'img2.example.com',
        'img3.example.com',
        'img4.example.com',
      ],
      hostStart: 0,
      signal: expect.any(AbortSignal),
    });
    expect(observer.disconnectCount).toBeGreaterThanOrEqual(1);
    wrapper.unmount();
  });

  it('renders a loaded image with accessible text and disposes it on unmount', async () => {
    const loaded = imageResult('blob:loaded-image');
    mocks.loadImagePage.mockResolvedValue(loaded);
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    MockIntersectionObserver.instances[0]!.trigger();
    await flushPromises();

    const image = wrapper.get('.reader-page__image');
    expect(image.attributes('src')).toBe('blob:loaded-image');
    expect(image.attributes('alt')).toBe('第 1 页');
    expect(image.attributes('loading')).toBe('lazy');

    wrapper.unmount();
    expect(loaded.dispose).toHaveBeenCalledTimes(1);
  });

  it('appends a decoded canvas without changing its dimensions and cleans it up', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 900;
    const dispose = vi.fn();
    mocks.loadImagePage.mockResolvedValue({
      kind: 'canvas',
      num: 10,
      canvas,
      dispose,
    } satisfies LoadedImagePage);
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    MockIntersectionObserver.instances[0]!.trigger();
    await flushPromises();
    await nextTick();

    const host = wrapper.get('.reader-canvas-host');
    expect(host.element.querySelector('canvas')).toBe(canvas);
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toBe('第 1 页');
    expect(canvas.style.width).toBe('100%');
    expect(canvas.style.height).toBe('auto');
    expect(canvas.style.display).toBe('block');
    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(900);

    const hostElement = host.element;
    wrapper.unmount();
    expect(hostElement.querySelector('canvas')).toBeNull();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('shows an error and retries from the next host offset', async () => {
    const loaded = imageResult('blob:retry');
    mocks.loadImagePage
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValueOnce(loaded);
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    MockIntersectionObserver.instances[0]!.trigger();
    await flushPromises();

    expect(wrapper.text()).toContain('第 1 页加载失败');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(mocks.loadImagePage).toHaveBeenCalledTimes(2);
    expect(mocks.loadImagePage).toHaveBeenLastCalledWith({
      photoId: '413446',
      filename: '00001.webp',
      scrambleId: 220980,
      hosts: [
        'img1.example.com',
        'img2.example.com',
        'img3.example.com',
        'img4.example.com',
      ],
      hostStart: 3,
      signal: expect.any(AbortSignal),
    });
    expect(wrapper.get('img').attributes('src')).toBe('blob:retry');
    wrapper.unmount();
  });

  it('ignores stale retry responses and disposes their results', async () => {
    const oldResult = deferred<LoadedImagePage>();
    const newResult = deferred<LoadedImagePage>();
    mocks.loadImagePage
      .mockRejectedValueOnce(new Error('failed'))
      .mockReturnValueOnce(oldResult.promise)
      .mockReturnValueOnce(newResult.promise);
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    MockIntersectionObserver.instances[0]!.trigger();
    await flushPromises();

    const retry = wrapper.get('button');
    await Promise.all([
      retry.trigger('click'),
      retry.trigger('click'),
    ]);
    expect(mocks.loadImagePage).toHaveBeenCalledTimes(3);

    const latest = imageResult('blob:latest');
    const stale = imageResult('blob:stale');
    newResult.resolve(latest);
    await flushPromises();
    expect(wrapper.get('img').attributes('src')).toBe('blob:latest');

    oldResult.resolve(stale);
    await flushPromises();
    expect(wrapper.get('img').attributes('src')).toBe('blob:latest');
    expect(stale.dispose).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('aborts the active request on unmount and discards a late result', async () => {
    const pending = deferred<LoadedImagePage>();
    mocks.loadImagePage.mockReturnValue(pending.promise);
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    MockIntersectionObserver.instances[0]!.trigger();
    const signal = mocks.loadImagePage.mock.calls[0]?.[0]?.signal as AbortSignal;

    wrapper.unmount();
    expect(signal.aborted).toBe(true);

    const late = imageResult('blob:late');
    pending.resolve(late);
    await flushPromises();
    expect(late.dispose).toHaveBeenCalledTimes(1);
  });

  it('loads immediately when IntersectionObserver is unavailable', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    mocks.loadImagePage.mockResolvedValue(imageResult());
    const wrapper = mount(ReaderPage, {
      props: pageProps(),
    });
    await flushPromises();

    expect(mocks.loadImagePage).toHaveBeenCalledTimes(1);
    expect(wrapper.find('img').exists()).toBe(true);
    wrapper.unmount();
  });
});
