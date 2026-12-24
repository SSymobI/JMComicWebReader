import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotFoundPage from '@/pages/[...slug].vue';

afterEach(() => {
  vi.unstubAllGlobals();
  document.title = 'JM Reader';
});

describe('not found page', () => {
  it('renders the 404 message and home link inside a single main without a header', () => {
    const wrapper = mount(NotFoundPage);

    expect(wrapper.findAll('main#main-content')).toHaveLength(1);
    expect(wrapper.find('header.app-header').exists()).toBe(false);
    expect(wrapper.get('main#main-content .error-state h2').text()).toBe('页面不存在');
    expect(wrapper.get('main#main-content .error-state p').text())
      .toBe('你访问的页面不存在或已被移除');
    const link = wrapper.get('main#main-content .error-state a');
    expect(link.text()).toBe('返回首页');
    expect(link.attributes('href')).toBe('/');

    wrapper.unmount();
  });

  it('sets the document title and restores the default on unmount', () => {
    document.title = 'JM Reader';
    const wrapper = mount(NotFoundPage);

    expect(document.title).toBe('页面不存在 · JM Reader');

    wrapper.unmount();
    expect(document.title).toBe('JM Reader');
  });

  it('does not request any JM API when rendered', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const wrapper = mount(NotFoundPage);

    expect(fetchSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });
});
