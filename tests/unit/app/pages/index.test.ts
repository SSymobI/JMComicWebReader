import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import IndexPage from '@/pages/index.vue';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  loadHistory: vi.fn(),
  saveHistory: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock('@/lib/history/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/history/storage')>();
  return {
    ...actual,
    loadHistory: mocks.loadHistory,
    saveHistory: mocks.saveHistory,
  };
});

vi.mock('naive-ui', () => ({
  NModal: defineComponent({
    name: 'NModal',
    props: { show: Boolean },
    emits: ['update:show'],
    setup(props, { slots }) {
      return () => (props.show
        ? h('div', {}, slots.default?.())
        : null);
    },
  }),
}));

beforeEach(() => {
  mocks.push.mockReset().mockResolvedValue(undefined);
  mocks.loadHistory.mockReset().mockReturnValue([]);
  mocks.saveHistory.mockReset().mockReturnValue(true);
  setActivePinia(createPinia());
});

describe('home page', () => {
  it('renders brand, large search box, history and carousel in a single main', async () => {
    const wrapper = mount(IndexPage);
    await flushPromises();
    expect(wrapper.findAll('main#main-content')).toHaveLength(1);
    expect(wrapper.find('header.app-header').exists()).toBe(false);
    expect(wrapper.get('h1').text()).toBe('JM Reader');
    expect(wrapper.get('.home-brand').attributes('href')).toBe('/');
    const logo = wrapper.get('img.home-brand__badge');
    expect(logo.attributes('src')).toBe('/favicon.ico');
    expect(logo.attributes('alt')).toBe('');
    expect(wrapper.get('input[aria-label="搜索 JM 号或链接"]').attributes('placeholder'))
      .toBe('输入 JM 号、链接或抽象文本');
    expect(wrapper.get('form').classes()).toContain('search-box--large');
    expect(wrapper.get('.search-box__submit').text()).toBe('检索');
    expect(wrapper.find('.history-panel').exists()).toBe(true);
    expect(wrapper.find('.carousel-background').exists()).toBe(true);
    const github = wrapper.get('a.home-github');
    expect(github.attributes('href')).toBe('https://github.com/SSymobI/JMComicWebReader');
    expect(github.attributes('target')).toBe('_blank');
    expect(github.attributes('rel')).toBe('noopener noreferrer');
    expect(github.attributes('aria-label')).toBe('在 GitHub 查看项目源码（在新标签页打开）');
    expect(github.get('svg').attributes('aria-hidden')).toBe('true');
  });

  it('navigates to the album route after a successful search', async () => {
    const wrapper = mount(IndexPage);
    await flushPromises();
    await wrapper.get('input').setValue('https://example.com/photo/413446');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(mocks.push).toHaveBeenCalledWith('/album/413446');
  });
});
