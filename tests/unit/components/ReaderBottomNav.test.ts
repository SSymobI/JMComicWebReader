import type { Chapter } from '@/types/jm';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ReaderBottomNav from '@/components/ReaderBottomNav.vue';

const chapters: Chapter[] = [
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
  {
    id: '413448',
    name: '第三话',
    sort: 3,
    index: 2,
  },
];

describe('readerBottomNav', () => {
  it('does not render for a single chapter', () => {
    const wrapper = mount(ReaderBottomNav, {
      props: {
        chapters: [chapters[0]!],
        currentId: '413446',
      },
    });

    expect(wrapper.find('nav').exists()).toBe(false);
  });

  it('disables previous at the first chapter and links to the next chapter', () => {
    const wrapper = mount(ReaderBottomNav, {
      props: { chapters, currentId: '413446' },
    });

    expect(wrapper.get('nav').attributes('aria-label')).toBe('章节底部导航');
    const previous = wrapper.findAll('button').find(button => button.text() === '上一话');
    expect(previous?.attributes('disabled')).toBeDefined();
    const next = wrapper.get('a');
    expect(next.text()).toBe('下一话');
    expect(next.attributes('href')).toBe('/read/413447');
  });

  it('links both directions in the middle', () => {
    const wrapper = mount(ReaderBottomNav, {
      props: { chapters, currentId: '413447' },
    });

    expect(wrapper.findAll('a').map(link => ({
      text: link.text(),
      href: link.attributes('href'),
    }))).toEqual([
      { text: '上一话', href: '/read/413446' },
      { text: '下一话', href: '/read/413448' },
    ]);
  });

  it('disables next at the last chapter and links to the previous chapter', () => {
    const wrapper = mount(ReaderBottomNav, {
      props: { chapters, currentId: '413448' },
    });

    const previous = wrapper.get('a');
    expect(previous.text()).toBe('上一话');
    expect(previous.attributes('href')).toBe('/read/413447');
    const next = wrapper.findAll('button').find(button => button.text() === '下一话');
    expect(next?.attributes('disabled')).toBeDefined();
  });
});
