import type { VueWrapper } from '@vue/test-utils';
import type { AlbumPageStatus } from '@/composables/useAlbumPage';
import type { AlbumDetail } from '@/types/jm';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, reactive, ref } from 'vue';
import AlbumPage from '@/pages/album/[albumId].vue';

const mocks = vi.hoisted(() => ({
  useAlbumPage: vi.fn(),
  push: vi.fn(),
  route: null as unknown as {
    params: { albumId: string };
    query: Record<string, string>;
  },
  getImageHosts: vi.fn(() => ['img.example.com']),
}));

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock('@/composables/useAlbumPage', () => ({
  useAlbumPage: mocks.useAlbumPage,
}));

vi.mock('@/stores/jm', () => ({
  useJmStore: () => ({ getImageHosts: mocks.getImageHosts }),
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

function makeAlbum(overrides: Partial<AlbumDetail> = {}): AlbumDetail {
  return {
    id: '404884',
    name: '测试漫画',
    authors: ['作者'],
    tags: ['标签'],
    description: '简介',
    likes: 1,
    views: 2,
    pageCount: 20,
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

function makeState() {
  return {
    status: ref<AlbumPageStatus>('loading'),
    album: ref<AlbumDetail | null>(null),
    error: ref(null),
    highlightChapterId: ref<string | null>(null),
    reload: vi.fn().mockResolvedValue(undefined),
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
    params: { albumId: '404884' },
    query: {},
  }) as typeof mocks.route;
  mocks.push.mockReset().mockResolvedValue(undefined);
  mocks.getImageHosts.mockReset().mockReturnValue(['img.example.com']);
  state = makeState();
  mocks.useAlbumPage.mockReset().mockReturnValue(state);
});

describe('album page', () => {
  it('shows loading state inside the shell and sidebar skeleton', async () => {
    const wrapper = mount(AlbumPage);
    await flushPromises();

    expect(wrapper.findAll('main#main-content')).toHaveLength(1);
    expect(wrapper.find('header.app-header').exists()).toBe(true);
    expect(wrapper.get('section[aria-busy="true"]').text()).toContain('正在加载漫画信息…');
    expect(wrapper.find('.info-skeleton').exists()).toBe(true);
    expect(wrapper.find('.comic-sidebar__share').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'ShareCardModal' }).exists()).toBe(false);
    expect(mocks.useAlbumPage).toHaveBeenCalledWith(
      expect.objectContaining({ value: '404884' }),
      expect.objectContaining({ value: undefined }),
    );
  });

  it('renders the cover and opens the first sorted chapter when reading starts', async () => {
    state.status.value = 'ready';
    state.album.value = makeAlbum();
    state.highlightChapterId.value = '413447';
    const wrapper = mount(AlbumPage);
    await settleSidebar(wrapper);

    const cover = wrapper.get('.comic-cover img');
    expect(cover.attributes('src')).toBe('https://img.example.com/media/albums/404884.jpg');
    expect(cover.attributes('alt')).toBe('测试漫画 封面');
    expect(wrapper.find('.error-state').exists()).toBe(false);

    await wrapper.get('.album-start').trigger('click');
    expect(mocks.push).toHaveBeenCalledWith('/read/413446');

    const links = wrapper.findAll('nav[aria-label="章节列表"] a');
    expect(links[1]!.attributes('aria-current')).toBe('true');
  });

  it('opens the mobile information drawer and keeps aria-expanded in sync', async () => {
    state.status.value = 'ready';
    state.album.value = makeAlbum();
    const wrapper = mount(AlbumPage);
    await settleSidebar(wrapper);

    const info = wrapper.get('.album-info-button');
    expect(info.attributes('aria-controls')).toBe('comic-sidebar');
    expect(info.attributes('aria-expanded')).toBe('false');

    await info.trigger('click');
    await nextTick();

    expect(wrapper.get('.album-info-button').attributes('aria-expanded')).toBe('true');
    expect(wrapper.find('.n-drawer-stub').exists()).toBe(true);
  });

  it('renders the not-found state without retry', async () => {
    state.status.value = 'not_found';
    const wrapper = mount(AlbumPage);
    await settleSidebar(wrapper);

    expect(wrapper.get('.error-state h2').text()).toBe('未找到该 JM 号');
    expect(wrapper.get('.error-state p').text()).toBe('请检查输入后重试');
    expect(wrapper.get('.error-state a').attributes('href')).toBe('/');
    expect(wrapper.get('.error-state a').text()).toBe('返回首页');
    expect(wrapper.find('.error-state button').exists()).toBe(false);
    expect(wrapper.text()).toContain('未找到所属漫画信息');
    expect(wrapper.find('.comic-sidebar__share').exists()).toBe(false);
    expect(wrapper.findComponent({ name: 'ShareCardModal' }).exists()).toBe(false);
  });

  it.each([
    ['unavailable', '接口暂不可用，请稍后重试'],
    ['structure_error', '接口数据异常，请稍后重试'],
  ] as const)('renders %s failures with retry', async (status, title) => {
    state.status.value = status;
    const wrapper = mount(AlbumPage);
    await flushPromises();

    expect(wrapper.get('.error-state h2').text()).toBe(title);
    const retry = wrapper.get('.error-state button');
    expect(retry.text()).toBe('重试');
    await retry.trigger('click');
    expect(state.reload).toHaveBeenCalledTimes(1);
  });

  it('delegates sidebar retry to reload without replacing the main area', async () => {
    state.status.value = 'unavailable';
    const wrapper = mount(AlbumPage);
    await settleSidebar(wrapper);

    expect(wrapper.get('.error-state h2').text()).toBe('接口暂不可用，请稍后重试');
    await wrapper.get('.comic-sidebar__panel .comic-sidebar__retry').trigger('click');
    expect(state.reload).toHaveBeenCalledTimes(1);
    expect(wrapper.get('.error-state h2').text()).toBe('接口暂不可用，请稍后重试');
  });

  it('opens the share card modal with album details from the sidebar', async () => {
    state.status.value = 'ready';
    state.album.value = makeAlbum({
      id: '404884',
      name: '测试漫画',
      authors: ['作者A', '作者B'],
    });
    const wrapper = mount(AlbumPage);
    await settleSidebar(wrapper);

    expect(wrapper.find('.share-card-modal-stub').exists()).toBe(false);
    await wrapper.get('.comic-sidebar__share').trigger('click');
    await nextTick();

    const modal = wrapper.getComponent({ name: 'ShareCardModal' });
    expect(modal.props()).toMatchObject({
      show: true,
      albumId: '404884',
      title: '测试漫画',
      author: '作者A / 作者B',
    });
    expect(wrapper.get('.share-card-modal-stub').text()).toBe('404884|测试漫画|作者A / 作者B');
  });
});
