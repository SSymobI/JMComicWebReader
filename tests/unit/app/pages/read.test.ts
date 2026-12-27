import type { VueWrapper } from '@vue/test-utils';
import type {
  AlbumLoadStatus,
  ReaderPageState,
  ReaderStatus,
} from '@/composables/useReaderPage';
import type { AlbumDetail, CachedChapter } from '@/types/jm';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, nextTick, reactive, ref } from 'vue';
import ReadPage from '@/pages/read/[photoId].vue';

const mocks = vi.hoisted(() => ({
  useReaderPage: vi.fn(),
  push: vi.fn(),
  getImageHosts: vi.fn(() => ['img.example.com']),
  route: null as unknown as {
    params: { photoId: string };
  },
  allEnabled: false,
  total: 20,
}));

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock('@/composables/useReaderPage', () => ({
  useReaderPage: mocks.useReaderPage,
}));

vi.mock('@/stores/jm', () => ({
  useJmStore: () => ({
    getImageHosts: mocks.getImageHosts,
  }),
}));

vi.mock('naive-ui', () => ({
  NDrawer: defineComponent({
    name: 'NDrawer',
    props: {
      show: Boolean,
      width: [String, Number],
      placement: String,
      maskClosable: Boolean,
      closeOnEsc: Boolean,
      autoFocus: Boolean,
      trapFocus: Boolean,
      blockScroll: Boolean,
      displayDirective: String,
    },
    emits: ['update:show'],
    setup(props, { slots }) {
      return () => (props.show
        ? h('div', { class: 'n-drawer-stub' }, slots.default?.())
        : null);
    },
  }),
}));

vi.mock('@/components/ShareCardModal.vue', () => ({
  default: defineComponent({
    name: 'ShareCardModal',
    props: {
      show: Boolean,
      albumId: String,
      title: String,
      author: String,
    },
    emits: ['update:show'],
    setup(props) {
      return () => (props.show
        ? h('div', { class: 'share-card-modal-stub' }, [
            props.albumId,
            props.title,
            props.author,
          ].join('|'))
        : null);
    },
  }),
}));

vi.mock('@/components/ReaderToolbar.vue', async () => {
  const { defineComponent, h } = await vi.importActual<typeof import('vue')>('vue');
  return {
    default: defineComponent({
      name: 'ReaderToolbar',
      props: {
        albumId: String,
        photoId: String,
        chapterName: String,
        chapters: Array,
        infoOpen: Boolean,
        currentPage: Number,
        totalPages: Number,
      },
      emits: ['openInfo'],
      setup(props, { emit }) {
        return () => h('div', { class: 'reader-toolbar-stub' }, [
          h('span', { class: 'toolbar-name' }, props.chapterName),
          h('button', {
            class: 'reader-info-button',
            onClick: () => emit('openInfo'),
          }, '漫画信息'),
        ]);
      },
    }),
  };
});

vi.mock('@/components/ReaderView.vue', async () => {
  const { defineComponent, h } = await vi.importActual<typeof import('vue')>('vue');
  return {
    default: defineComponent({
      name: 'ReaderView',
      props: {
        chapter: Object,
        albumId: String,
        photoId: String,
      },
      emits: ['update:currentPage', 'update:firstPageVisible'],
      setup(_props, { slots }) {
        return () => h('section', { class: 'reader-view-stub' }, [
          slots.footer?.({
            allEnabled: mocks.allEnabled,
            total: mocks.total,
          }),
        ]);
      },
    }),
  };
});

vi.mock('@/components/ReaderBottomNav.vue', async () => {
  const { defineComponent, h } = await vi.importActual<typeof import('vue')>('vue');
  return {
    default: defineComponent({
      name: 'ReaderBottomNav',
      props: {
        chapters: Array,
        currentId: String,
      },
      setup() {
        return () => h('nav', { class: 'reader-bottom-stub' }, '章节底部导航');
      },
    }),
  };
});

function makeChapter(overrides: Partial<CachedChapter> = {}): CachedChapter {
  return {
    photoId: '413446',
    albumId: '400222',
    name: '第一话',
    images: ['00001.webp', '00002.webp'],
    scrambleId: 220980,
    scrambleFallback: false,
    ...overrides,
  };
}

function makeAlbum(overrides: Partial<AlbumDetail> = {}): AlbumDetail {
  return {
    id: '400222',
    name: '测试漫画',
    authors: ['作者'],
    tags: [],
    description: '',
    likes: 1,
    views: 2,
    pageCount: 2,
    commentCount: 3,
    chapters: [
      {
        id: '413446',
        name: '第一话',
        sort: 1,
        index: 0,
      },
      {
        id: '413447',
        name: '第二话',
        sort: 2,
        index: 1,
      },
    ],
    isSingleChapter: false,
    ...overrides,
  };
}

function makeState(): ReaderPageState {
  const sidebarAlbum = ref<AlbumDetail | null>(null);
  const albumStatus = ref<AlbumLoadStatus>('loading');
  return {
    status: ref<ReaderStatus>('loading'),
    chapter: ref<CachedChapter | null>(null),
    album: ref<AlbumDetail | null>(null),
    sidebarAlbum,
    readerChapters: computed(() => sidebarAlbum.value?.chapters ?? []),
    albumStatus,
    sidebarErrorCode: computed(() => {
      if (sidebarAlbum.value) {
        return null;
      }
      if (albumStatus.value === 'not_found') {
        return 'NOT_FOUND';
      }
      if (albumStatus.value === 'structure_error') {
        return 'STRUCTURE_ERROR';
      }
      if (albumStatus.value === 'unavailable') {
        return 'UNAVAILABLE';
      }
      return null;
    }),
    retryChapter: vi.fn().mockResolvedValue(undefined),
    retryAlbum: vi.fn().mockResolvedValue(undefined),
  };
}

let state: ReturnType<typeof makeState>;

async function settleSidebar(wrapper: VueWrapper): Promise<void> {
  await flushPromises();
  await vi.waitFor(() => {
    expect(wrapper.find('.comic-sidebar__desktop').exists()).toBe(true);
  });
}

beforeEach(() => {
  mocks.route = reactive({
    params: { photoId: '413446' },
  }) as typeof mocks.route;
  mocks.allEnabled = false;
  mocks.total = 20;
  mocks.push.mockReset().mockResolvedValue(undefined);
  mocks.getImageHosts.mockReset().mockReturnValue(['img.example.com']);
  state = makeState();
  mocks.useReaderPage.mockReset().mockReturnValue(state);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('read page', () => {
  it('shows the dark loading state inside the shell and keeps the sidebar loading', async () => {
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    expect(wrapper.findAll('main#main-content')).toHaveLength(1);
    expect(wrapper.find('header.app-header').exists()).toBe(true);
    expect(wrapper.get('section[aria-busy="true"]').text()).toContain('正在加载章节…');
    expect(wrapper.find('.reader-view-stub').exists()).toBe(false);
    expect(wrapper.find('.error-state').exists()).toBe(false);
    expect(wrapper.find('.info-skeleton').exists()).toBe(true);
    expect(wrapper.find('.comic-sidebar__share').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'ShareCardModal' }).exists()).toBe(false);
    expect(mocks.useReaderPage.mock.calls[0]?.[0]?.value).toBe('413446');
    expect(wrapper.getComponent({ name: 'ComicSidebar' }).props()).toMatchObject({
      album: null,
      loading: true,
      errorCode: null,
      activeChapterId: '413446',
      drawerOpen: false,
    });
  });

  it('renders toolbar, reader and sidebar with the loaded chapter data', async () => {
    const chapter = makeChapter();
    const album = makeAlbum();
    state.status.value = 'ready';
    state.chapter.value = chapter;
    state.album.value = album;
    state.sidebarAlbum.value = album;
    state.albumStatus.value = 'ready';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    expect(wrapper.find('.error-state').exists()).toBe(false);
    expect(wrapper.getComponent({ name: 'ReaderToolbar' }).props()).toMatchObject({
      albumId: '400222',
      photoId: '413446',
      chapterName: '第一话',
      chapters: album.chapters,
      infoOpen: false,
      currentPage: 1,
      totalPages: 2,
    });
    expect(wrapper.getComponent({ name: 'ReaderView' }).props()).toMatchObject({
      albumId: '400222',
      photoId: '413446',
    });
    expect(wrapper.getComponent({ name: 'ReaderView' }).props('chapter')).toEqual(chapter);
    expect(wrapper.find('.reader-bottom-stub').exists()).toBe(false);
    expect(wrapper.getComponent({ name: 'ComicSidebar' }).props()).toMatchObject({
      album,
      loading: false,
      activeChapterId: '413446',
    });
  });

  it('renders bottom navigation only when the footer reports all pages enabled', async () => {
    const album = makeAlbum();
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = album;
    state.sidebarAlbum.value = album;
    state.albumStatus.value = 'ready';
    mocks.allEnabled = true;
    mocks.total = 2;
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    const bottomNav = wrapper.getComponent({ name: 'ReaderBottomNav' });
    expect(bottomNav.props()).toEqual({
      chapters: album.chapters,
      currentId: '413446',
    });
    expect(wrapper.get('.reader-bottom-stub').text()).toBe('章节底部导航');
  });

  it('opens the sidebar drawer from the toolbar info action', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = makeAlbum();
    state.sidebarAlbum.value = makeAlbum();
    state.albumStatus.value = 'ready';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    await wrapper.get('.reader-info-button').trigger('click');
    await nextTick();

    expect(wrapper.getComponent({ name: 'ReaderToolbar' }).props('infoOpen')).toBe(true);
    expect(wrapper.getComponent({ name: 'ComicSidebar' }).props('drawerOpen')).toBe(true);
  });

  it('renders the not-found state without retry and keeps the sidebar mounted', async () => {
    state.status.value = 'not_found';
    state.albumStatus.value = 'not_found';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    expect(wrapper.get('.error-state h2').text()).toBe('未找到该章节');
    expect(wrapper.get('.error-state p').text()).toBe('请检查链接或返回首页重试');
    const link = wrapper.get('.error-state a');
    expect(link.text()).toBe('返回首页');
    expect(link.attributes('href')).toBe('/');
    expect(wrapper.find('.error-state button').exists()).toBe(false);
    expect(wrapper.find('.reader-view-stub').exists()).toBe(false);
    expect(wrapper.getComponent({ name: 'ComicSidebar' }).props('errorCode')).toBe('NOT_FOUND');
    expect(wrapper.find('.comic-sidebar__share').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'ShareCardModal' }).exists()).toBe(false);
  });

  it.each([
    [
      'unavailable',
      '章节加载失败，接口暂不可用',
      '请稍后重试',
      true,
      '返回详情',
      '/album/400222?chapter=413446',
    ],
    [
      'structure_error',
      '章节数据异常，请稍后重试',
      undefined,
      false,
      '返回首页',
      '/',
    ],
    [
      'chapter_empty',
      '本章节暂无可用图片',
      '可尝试重试或返回详情',
      true,
      '返回详情',
      '/album/400222?chapter=413446',
    ],
  ] as const)(
    'renders %s with retry and the correct return link',
    async (status, title, description, hasAlbum, linkText, linkHref) => {
      state.status.value = status;
      state.album.value = hasAlbum
        ? makeAlbum()
        : null;
      state.albumStatus.value = hasAlbum ? 'ready' : 'unavailable';
      const wrapper = mount(ReadPage);
      await settleSidebar(wrapper);

      expect(wrapper.get('.error-state h2').text()).toBe(title);
      if (description) {
        expect(wrapper.get('.error-state p').text()).toBe(description);
      }
      else {
        expect(wrapper.find('.error-state__description').exists()).toBe(false);
      }

      const retry = wrapper.get('.error-state button');
      expect(retry.text()).toBe('重试');
      await retry.trigger('click');
      expect(state.retryChapter).toHaveBeenCalledTimes(1);

      const link = wrapper.get('.error-state a');
      expect(link.text()).toBe(linkText);
      expect(link.attributes('href')).toBe(linkHref);
      expect(wrapper.get('.error-state h2').text()).toBe(title);
    },
  );

  it('delegates sidebar retry to retryAlbum without reloading the chapter', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = null;
    state.sidebarAlbum.value = null;
    state.albumStatus.value = 'unavailable';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    await wrapper.get('.comic-sidebar__panel .comic-sidebar__retry').trigger('click');

    expect(state.retryAlbum).toHaveBeenCalledTimes(1);
    expect(state.retryChapter).not.toHaveBeenCalled();
    expect(wrapper.find('.reader-view-stub').exists()).toBe(true);
  });

  it('scrolls to the top after the route photo id changes', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = makeAlbum();
    state.sidebarAlbum.value = makeAlbum();
    state.albumStatus.value = 'ready';
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);
    expect(scrollTo).not.toHaveBeenCalled();

    mocks.route.params.photoId = '413447';
    await nextTick();
    await flushPromises();

    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(wrapper.getComponent({ name: 'ReaderToolbar' }).props('photoId')).toBe('413447');
    vi.unstubAllGlobals();
  });

  it('opens the share card modal with sidebar album details', async () => {
    const album = makeAlbum({
      id: '400222',
      name: '测试漫画',
      authors: ['作者A', '作者B'],
    });
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = album;
    state.sidebarAlbum.value = album;
    state.albumStatus.value = 'ready';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    expect(wrapper.find('.share-card-modal-stub').exists()).toBe(false);
    await wrapper.get('.comic-sidebar__share').trigger('click');
    await nextTick();

    const modal = wrapper.getComponent({ name: 'ShareCardModal' });
    expect(modal.props()).toMatchObject({
      show: true,
      albumId: '400222',
      title: '测试漫画',
      author: '作者A / 作者B',
    });
    expect(wrapper.get('.share-card-modal-stub').text()).toBe('400222|测试漫画|作者A / 作者B');
  });

  it('updates the toolbar counter from reader page events and resets on chapter change', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = makeAlbum();
    state.sidebarAlbum.value = makeAlbum();
    state.albumStatus.value = 'ready';
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    wrapper.getComponent({ name: 'ReaderView' }).vm.$emit('update:currentPage', 2);
    await nextTick();
    expect(wrapper.getComponent({ name: 'ReaderToolbar' }).props()).toMatchObject({
      currentPage: 2,
      totalPages: 2,
    });

    mocks.route.params.photoId = '413447';
    await nextTick();
    await flushPromises();
    expect(wrapper.getComponent({ name: 'ReaderToolbar' }).props('currentPage')).toBe(1);
  });

  it('collapses the mobile header after the first page leaves and restores it on chapter change', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = makeAlbum();
    state.sidebarAlbum.value = makeAlbum();
    state.albumStatus.value = 'ready';
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 1023px)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);
    const headerBefore = wrapper.get('header.app-header');
    expect(headerBefore.classes()).toContain('h-14');
    expect(headerBefore.classes()).not.toContain('h-0');
    expect(headerBefore.attributes('aria-hidden')).toBeUndefined();

    wrapper.getComponent({ name: 'ReaderView' }).vm.$emit('update:firstPageVisible', false);
    await nextTick();
    const headerCollapsed = wrapper.get('header.app-header');
    expect(headerCollapsed.classes()).toContain('h-0');
    expect(headerCollapsed.attributes('aria-hidden')).toBe('true');
    expect(headerCollapsed.attributes('inert')).toBeDefined();

    mocks.route.params.photoId = '413447';
    await nextTick();
    await flushPromises();
    const headerRestored = wrapper.get('header.app-header');
    expect(headerRestored.classes()).not.toContain('h-0');
    expect(headerRestored.attributes('aria-hidden')).toBeUndefined();
  });

  it('keeps the header visible on desktop even after the first page leaves', async () => {
    state.status.value = 'ready';
    state.chapter.value = makeChapter();
    state.album.value = makeAlbum();
    state.sidebarAlbum.value = makeAlbum();
    state.albumStatus.value = 'ready';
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
    const wrapper = mount(ReadPage);
    await settleSidebar(wrapper);

    wrapper.getComponent({ name: 'ReaderView' }).vm.$emit('update:firstPageVisible', false);
    await nextTick();
    const header = wrapper.get('header.app-header');
    expect(header.classes()).not.toContain('h-0');
    expect(header.attributes('aria-hidden')).toBeUndefined();
  });
});
