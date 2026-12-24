import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import App from '@/app.vue';
import AppFooter from '@/components/AppFooter.vue';
import AppHeader from '@/components/AppHeader.vue';
import SearchBox from '@/components/SearchBox.vue';

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  useRoute: () => ({
    path: '/',
  }),
}));

describe('global shell', () => {
  it('renders the app header brand link and compact search box', () => {
    const wrapper = mount(AppHeader);
    const brand = wrapper.get('a[aria-label="JM Reader 首页"]');
    expect(brand.attributes('href')).toBe('/');
    const logo = brand.get('img.app-header__badge');
    expect(logo.attributes('src')).toBe('/favicon.ico');
    expect(logo.attributes('alt')).toBe('');
    expect(brand.text()).toContain('JM Reader');
    expect(wrapper.findComponent(SearchBox).exists()).toBe(true);
    expect(wrapper.get('input[aria-label="搜索 JM 号或链接"]').exists()).toBe(true);
    const github = wrapper.get('a.app-header__github');
    expect(github.attributes('href')).toBe('https://github.com/SSymobI/JMComicWebReader');
    expect(github.attributes('target')).toBe('_blank');
    expect(github.attributes('rel')).toBe('noopener noreferrer');
    expect(github.attributes('aria-label')).toBe('在 GitHub 查看项目源码（在新标签页打开）');
    expect(github.get('svg').attributes('aria-hidden')).toBe('true');
  });

  it('renders the fixed footer disclaimer with contentinfo role', () => {
    const wrapper = mount(AppFooter);
    const footer = wrapper.get('footer[role="contentinfo"]');
    expect(footer.text()).toBe('本站为非官方第三方工具，与 JMComic 官方无关。内容可能包含成人向信息，仅限 18 岁及以上用户访问。');
  });

  it('renders skip link, page outlet and footer in app root', () => {
    const wrapper = mount(App);
    const skip = wrapper.get('a[href="#main-content"]');
    expect(skip.text()).toBe('跳到主要内容');
    expect(wrapper.find('[data-test="nuxt-page"]').exists()).toBe(true);
    expect(wrapper.find('footer[role="contentinfo"]').exists()).toBe(true);
  });
});
