import type { AlbumDetail, ApiErrorCode } from '@/types/jm';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import ComicSidebar from '@/components/ComicSidebar.vue';

const mocks = vi.hoisted(() => ({
  getImageHosts: vi.fn(() => ['img.example.com']),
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
    setup(props, { slots, emit }) {
      return () => (props.show
        ? h('div', { class: 'n-drawer-stub' }, [
            h('button', {
              class: 'n-drawer-stub__mask',
              onClick: () => emit('update:show', false),
            }),
            slots.default?.(),
          ])
        : null);
    },
  }),
}));

function makeAlbum(overrides: Partial<AlbumDetail> = {}): AlbumDetail {
  return {
    id: '404884',
    name: '测试漫画',
    authors: ['作者甲', '作者乙'],
    tags: ['标签一', '标签二'],
    description: '第一行\n第二行',
    likes: 12345,
    views: 67890,
    pageCount: 160,
    commentCount: 42,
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

describe('comicSidebar', () => {
  it('shows an accessible info skeleton while loading or awaiting data', () => {
    const loading = mount(ComicSidebar, {
      props: {
        album: null,
        loading: true,
        errorCode: null,
        activeChapterId: null,
        drawerOpen: false,
      },
    });
    expect(loading.get('.info-skeleton').attributes('aria-busy')).toBe('true');
    expect(loading.get('.info-skeleton').attributes('aria-label')).toBe('正在加载漫画信息');

    const empty = mount(ComicSidebar, {
      props: {
        album: null,
        loading: false,
        errorCode: null,
        drawerOpen: false,
      },
    });
    expect(empty.find('.info-skeleton').exists()).toBe(true);
  });

  it('renders not-found sidebar failures without retry and other failures with retry', async () => {
    const notFound = mount(ComicSidebar, {
      props: {
        album: null,
        loading: false,
        errorCode: 'NOT_FOUND' as ApiErrorCode,
        drawerOpen: false,
      },
    });
    expect(notFound.text()).toContain('未找到所属漫画信息');
    expect(notFound.findAll('button').some(button => button.text() === '重试')).toBe(false);

    const unavailable = mount(ComicSidebar, {
      props: {
        album: null,
        loading: false,
        errorCode: 'UNAVAILABLE',
        drawerOpen: false,
      },
    });
    expect(unavailable.text()).toContain('漫画信息加载失败');
    await unavailable.get('.comic-sidebar__retry').trigger('click');
    expect(unavailable.emitted('retry')).toHaveLength(1);
  });

  it('renders all album fields, four stats, chapters and the share action', async () => {
    const wrapper = mount(ComicSidebar, {
      props: {
        album: makeAlbum(),
        loading: false,
        errorCode: null,
        activeChapterId: '413447',
        drawerOpen: false,
      },
    });

    const cover = wrapper.get('.comic-sidebar__cover img');
    expect(cover.attributes('src')).toBe('https://img.example.com/media/albums/404884.jpg');
    expect(cover.attributes('alt')).toBe('测试漫画 封面');
    expect(wrapper.text()).toContain('测试漫画');
    expect(wrapper.text()).toContain('JM404884');
    expect(wrapper.text()).toContain('作者甲 / 作者乙');
    expect(wrapper.text()).toContain('喜欢');
    expect(wrapper.text()).toContain('12,345');
    expect(wrapper.text()).toContain('浏览');
    expect(wrapper.text()).toContain('67,890');
    expect(wrapper.text()).toContain('页数');
    expect(wrapper.text()).toContain('160');
    expect(wrapper.text()).toContain('评论');
    expect(wrapper.text()).toContain('42');
    expect(wrapper.text()).not.toContain('收藏');
    expect(wrapper.text()).not.toContain('评分');
    expect(wrapper.text()).toContain('标签一');
    expect(wrapper.text()).toContain('标签二');
    expect(wrapper.get('.comic-sidebar__description').text()).toBe('第一行\n第二行');

    const links = wrapper.findAll('nav[aria-label="章节列表"] a');
    expect(links).toHaveLength(2);
    expect(links[1]!.attributes('aria-current')).toBe('true');

    const share = wrapper.findAll('button').find(button => button.text() === '生成分享卡片');
    expect(share).toBeDefined();
    await share!.trigger('click');
    expect(wrapper.emitted('share')).toHaveLength(1);
  });

  it('renders empty-value placeholders and falls back when the cover fails', async () => {
    const wrapper = mount(ComicSidebar, {
      props: {
        album: makeAlbum({
          authors: [],
          tags: [],
          description: '',
        }),
        loading: false,
        errorCode: null,
        drawerOpen: false,
      },
    });
    expect(wrapper.text()).toContain('未知作者');
    expect(wrapper.text()).toContain('暂无标签');
    expect(wrapper.text()).toContain('暂无简介');

    await wrapper.get('.comic-sidebar__cover img').trigger('error');
    expect(wrapper.find('.comic-sidebar__cover img').exists()).toBe(false);
    expect(wrapper.get('.comic-sidebar__cover').text()).toContain('暂无封面');
  });

  it('toggles the desktop sidebar with the correct accessible name and state', async () => {
    const wrapper = mount(ComicSidebar, {
      props: {
        album: makeAlbum(),
        loading: false,
        errorCode: null,
        drawerOpen: false,
      },
    });
    const toggle = wrapper.get('.comic-sidebar__toggle');
    const sharedClasses = [
      'fixed',
      'top-1/2',
      'rounded-l-full',
      'border',
      'border-r-0',
      'border-line',
      'bg-surface',
      'transition-[right,color,background-color]',
      'duration-300',
    ];
    expect(toggle.classes()).toEqual(expect.arrayContaining(sharedClasses));
    expect(toggle.classes()).toContain('right-[360px]');
    expect(toggle.classes()).not.toContain('right-0');
    expect(toggle.attributes('aria-label')).toBe('收起漫画信息');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(toggle.attributes('title')).toBe('收起漫画信息');
    expect(toggle.get('.comic-sidebar__toggle-icon').attributes('data-direction')).toBe('right');

    await toggle.trigger('click');
    expect(toggle.classes()).toEqual(expect.arrayContaining(sharedClasses));
    expect(toggle.classes()).toContain('right-0');
    expect(toggle.classes()).not.toContain('right-[360px]');
    expect(toggle.attributes('aria-label')).toBe('展开漫画信息');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('title')).toBe('展开漫画信息');
    expect(toggle.get('.comic-sidebar__toggle-icon').attributes('data-direction')).toBe('left');
    expect(wrapper.get('.comic-sidebar__panel').attributes('style')).toContain('display: none');

    await toggle.trigger('click');
    expect(toggle.classes()).toEqual(expect.arrayContaining(sharedClasses));
    expect(toggle.classes()).toContain('right-[360px]');
    expect(toggle.attributes('aria-label')).toBe('收起漫画信息');
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(toggle.get('.comic-sidebar__toggle-icon').attributes('data-direction')).toBe('right');
  });

  it('configures the mobile drawer and emits close updates from the close button and mask', async () => {
    const wrapper = mount(ComicSidebar, {
      props: {
        album: makeAlbum(),
        loading: false,
        errorCode: null,
        drawerOpen: true,
      },
    });

    const drawer = wrapper.findComponent({ name: 'NDrawer' });
    expect(drawer.props()).toMatchObject({
      show: true,
      placement: 'right',
      width: 'min(90vw, 360px)',
      maskClosable: true,
      closeOnEsc: true,
      autoFocus: true,
      trapFocus: true,
      blockScroll: true,
    });

    const drawerRoot = wrapper.get('.n-drawer-stub');
    expect(drawerRoot.find('#comic-sidebar').exists()).toBe(true);
    await drawerRoot.get('button[aria-label="关闭漫画信息"]').trigger('click');
    expect(wrapper.emitted('update:drawerOpen')?.at(-1)).toEqual([false]);

    await drawerRoot.get('.n-drawer-stub__mask').trigger('click');
    expect(wrapper.emitted('update:drawerOpen')?.at(-1)).toEqual([false]);
  });
});
