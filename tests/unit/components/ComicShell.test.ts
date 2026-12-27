import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import ComicShell from '@/components/ComicShell.vue';

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe('comicShell', () => {
  it('renders the header, one main landmark and the sidebar slot with state', () => {
    const wrapper = mount(ComicShell, {
      props: { drawerOpen: true },
      slots: {
        default: '<p class="main-content">漫画内容</p>',
        sidebar: props => h('p', { class: 'sidebar-state' }, String(props.drawerOpen)),
      },
    });

    expect(wrapper.find('header.app-header').exists()).toBe(true);
    expect(wrapper.findAll('main#main-content')).toHaveLength(1);
    expect(wrapper.get('.main-content').text()).toBe('漫画内容');
    expect(wrapper.get('aside[aria-label="漫画信息"]').exists()).toBe(true);
    expect(wrapper.get('.sidebar-state').text()).toBe('true');
  });

  it('passes the collapsed header state to the app header', () => {
    const wrapper = mount(ComicShell, {
      props: { drawerOpen: false, headerCollapsed: true },
      slots: { default: '<p>漫画内容</p>' },
    });
    const header = wrapper.get('header.app-header');
    expect(header.classes()).toContain('h-0');
    expect(header.attributes('aria-hidden')).toBe('true');
  });
});
