import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ErrorState from '@/components/ErrorState.vue';
import InfoSkeleton from '@/components/InfoSkeleton.vue';

describe('errorState', () => {
  it('renders an alert block with title, optional description and action slot', () => {
    const wrapper = mount(ErrorState, {
      props: {
        title: '未找到该 JM 号',
        description: '请检查输入后重试',
      },
      slots: {
        default: '<a href="/">返回首页</a>',
      },
    });
    expect(wrapper.get('[role="alert"]').exists()).toBe(true);
    expect(wrapper.get('h2').text()).toBe('未找到该 JM 号');
    expect(wrapper.get('p').text()).toBe('请检查输入后重试');
    expect(wrapper.get('a').text()).toBe('返回首页');
  });

  it('omits description when not provided', () => {
    const wrapper = mount(ErrorState, {
      props: { title: '加载失败' },
    });
    expect(wrapper.find('p').exists()).toBe(false);
  });
});

describe('infoSkeleton', () => {
  it('exposes busy state and label with silent structural blocks', () => {
    const wrapper = mount(InfoSkeleton);
    const root = wrapper.get('.info-skeleton');
    expect(root.attributes('aria-busy')).toBe('true');
    expect(root.attributes('aria-label')).toBe('正在加载漫画信息');
    expect(root.text().trim()).toBe('');
    expect(wrapper.findAll('[aria-hidden="true"]').length).toBeGreaterThanOrEqual(6);
  });

  it('supports a custom accessible label', () => {
    const wrapper = mount(InfoSkeleton, {
      props: { label: '加载中' },
    });
    expect(wrapper.get('.info-skeleton').attributes('aria-label')).toBe('加载中');
  });
});
