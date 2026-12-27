import type { CachedChapter } from '@/types/jm';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import ReaderView from '@/components/ReaderView.vue';

const mocks = vi.hoisted(() => ({
  getImageHosts: vi.fn(),
}));

vi.mock('@/stores/jm', () => ({
  useJmStore: () => ({ getImageHosts: mocks.getImageHosts }),
}));

vi.mock('@/components/ReaderPage.vue', async () => {
  const { defineComponent } = await vi.importActual<typeof import('vue')>('vue');
  return {
    default: defineComponent({
      name: 'ReaderPage',
      props: {
        pageNumber: Number,
        photoId: String,
        filename: String,
        scrambleId: Number,
        hosts: Array,
      },
      setup(props) {
        return () => h('div', {
          'class': 'reader-page reader-page-stub',
          'data-page-number': String(props.pageNumber),
          'data-page': props.pageNumber,
          'data-photo-id': props.photoId,
          'data-filename': props.filename,
          'data-hosts': props.hosts.join(','),
        });
      },
    }),
  };
});

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];

  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  readonly observed: Element[] = [];
  observeCount = 0;
  disconnectCount = 0;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observeCount += 1;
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

function makeChapter(imageCount: number, photoId = '413446'): CachedChapter {
  return {
    photoId,
    albumId: '400222',
    name: '第一话',
    images: Array.from(
      { length: imageCount },
      (_, index) => `${String(index + 1).padStart(5, '0')}.webp`,
    ),
    scrambleId: 220980,
    scrambleFallback: false,
  };
}

function mountView(chapter = makeChapter(25)) {
  return mount(ReaderView, {
    props: {
      chapter,
      albumId: '400222',
      photoId: chapter.photoId,
    },
    slots: {
      footer: (slotProps: { allEnabled: boolean; total: number }) => h(
        'div',
        { class: 'reader-footer-state' },
        `${slotProps.allEnabled}-${slotProps.total}`,
      ),
    },
  });
}

function mountViewInScroller(chapter = makeChapter(25)) {
  const Host = defineComponent({
    setup() {
      return () => h('main', { class: 'test-scroller' }, [
        h(ReaderView, {
          chapter,
          albumId: '400222',
          photoId: chapter.photoId,
        }),
      ]);
    },
  });
  return mount(Host);
}

beforeEach(() => {
  mocks.getImageHosts.mockReset().mockReturnValue(['img.example.com', 'img2.example.com']);
  MockIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('readerView', () => {
  it('initially renders only ten pages and updates batches when the sentinel intersects', async () => {
    const wrapper = mountView();
    const observer = MockIntersectionObserver.instances[0]!;

    expect(observer.options?.rootMargin).toBe('600px 0px');
    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(10);
    expect(wrapper.get('.reader-page-stub').attributes()).toMatchObject({
      'data-page': '1',
      'data-photo-id': '413446',
      'data-filename': '00001.webp',
      'data-hosts': 'img.example.com,img2.example.com',
    });
    expect(wrapper.get('.reader-view__sentinel').attributes('aria-hidden')).toBe('true');
    expect(wrapper.get('.reader-footer-state').text()).toBe('false-25');
    expect(mocks.getImageHosts).toHaveBeenCalled();

    observer.trigger(false);
    await nextTick();
    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(10);

    observer.trigger(true);
    await flushPromises();
    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(20);
    expect(observer.observeCount).toBe(2);

    observer.trigger(true);
    await flushPromises();
    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(25);
    expect(wrapper.get('.reader-footer-state').text()).toBe('true-25');
    wrapper.unmount();
  });

  it('resets the enabled batch when the chapter changes', async () => {
    const wrapper = mountView();
    const observer = MockIntersectionObserver.instances[0]!;
    observer.trigger(true);
    await flushPromises();
    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(20);

    const nextChapter = makeChapter(30, '413447');
    await wrapper.setProps({
      chapter: nextChapter,
      photoId: nextChapter.photoId,
    });
    await flushPromises();

    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(10);
    expect(wrapper.get('.reader-page-stub').attributes('data-photo-id')).toBe('413447');
    expect(wrapper.get('.reader-footer-state').text()).toBe('false-30');
    wrapper.unmount();
  });

  it('enables every page when IntersectionObserver is unavailable', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const wrapper = mountView(makeChapter(12));
    await flushPromises();

    expect(wrapper.findAll('.reader-page-stub')).toHaveLength(12);
    expect(wrapper.get('.reader-footer-state').text()).toBe('true-12');
    wrapper.unmount();
  });

  it('disconnects its observer on unmount', () => {
    const wrapper = mountView();
    const observer = MockIntersectionObserver.instances[0]!;
    wrapper.unmount();
    expect(observer.disconnectCount).toBeGreaterThanOrEqual(1);
  });

  it('emits the page crossing the reading reference line on scroll', async () => {
    let pageOffset = 0;
    const rect = (top: number, bottom: number) => ({
      top,
      bottom,
      left: 0,
      right: 300,
      width: 300,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.matches('main')) {
        return rect(0, 600);
      }
      const pageNumber = Number(this.dataset.pageNumber);
      if (pageNumber > 0) {
        return rect((pageNumber - 1) * 500 - pageOffset, pageNumber * 500 - pageOffset);
      }
      return rect(0, 0);
    });

    const wrapper = mountViewInScroller();
    const readerView = wrapper.getComponent(ReaderView);
    const scroller = wrapper.get('main');

    pageOffset = 450;
    await scroller.trigger('scroll');
    await vi.waitFor(() => {
      const events = readerView.emitted('update:currentPage') ?? [];
      expect(events[events.length - 1]).toEqual([2]);
    });
    wrapper.unmount();
  });

  it('reports when the first page leaves and re-enters the visible reading area', async () => {
    let pageOffset = 0;
    const rect = (top: number, bottom: number) => ({
      top,
      bottom,
      left: 0,
      right: 300,
      width: 300,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.matches('main')) {
        return rect(0, 600);
      }
      const pageNumber = Number(this.dataset.pageNumber);
      if (pageNumber > 0) {
        return rect((pageNumber - 1) * 500 - pageOffset, pageNumber * 500 - pageOffset);
      }
      return rect(0, 0);
    });

    const chapter = ref(makeChapter(25));
    const photoId = ref(chapter.value.photoId);
    const Host = defineComponent({
      setup() {
        return () => h('main', { class: 'test-scroller' }, [
          h(ReaderView, {
            chapter: chapter.value,
            albumId: '400222',
            photoId: photoId.value,
          }),
        ]);
      },
    });
    const wrapper = mount(Host);
    const readerView = wrapper.getComponent(ReaderView);
    const scroller = wrapper.get('main');

    pageOffset = 550;
    await scroller.trigger('scroll');
    await vi.waitFor(() => {
      const events = readerView.emitted('update:firstPageVisible') ?? [];
      expect(events[events.length - 1]).toEqual([false]);
    });

    pageOffset = 400;
    await scroller.trigger('scroll');
    await vi.waitFor(() => {
      const events = readerView.emitted('update:firstPageVisible') ?? [];
      expect(events[events.length - 1]).toEqual([true]);
    });

    pageOffset = 550;
    await scroller.trigger('scroll');
    await vi.waitFor(() => {
      const events = readerView.emitted('update:firstPageVisible') ?? [];
      expect(events[events.length - 1]).toEqual([false]);
    });

    chapter.value = makeChapter(25, '413447');
    photoId.value = chapter.value.photoId;
    await flushPromises();
    const events = readerView.emitted('update:firstPageVisible') ?? [];
    expect(events[events.length - 1]).toEqual([true]);
    wrapper.unmount();
  });
});
