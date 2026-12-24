import type { Chapter } from '@/types/jm';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import ChapterList from '@/components/ChapterList.vue';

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('chapterList', () => {
  it('renders chapter links and marks only the active chapter with aria-current', () => {
    const wrapper = mount(ChapterList, {
      props: { chapters, activeChapterId: '413447' },
    });

    expect(wrapper.get('nav').attributes('aria-label')).toBe('章节列表');
    const links = wrapper.findAll('a');
    expect(links.map(link => link.attributes('href'))).toEqual([
      '/read/413446',
      '/read/413447',
      '/read/413448',
    ]);
    expect(links[0]!.attributes('aria-current')).toBeUndefined();
    expect(links[1]!.attributes('aria-current')).toBe('true');
    expect(links[2]!.attributes('aria-current')).toBeUndefined();
    expect(links[1]!.text()).toContain('第二话');
    expect(links[1]!.classes()).toContain('chapter-list__link--active');
  });

  it('scrolls the active item into the center on mount and when it changes', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    const wrapper = mount(ChapterList, {
      props: { chapters, activeChapterId: '413446' },
    });
    await nextTick();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });

    scrollIntoView.mockClear();
    await wrapper.setProps({ activeChapterId: '413448' });
    await nextTick();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
  });

  it('does not throw when scrollIntoView is unavailable', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: undefined,
    });
    const wrapper = mount(ChapterList, {
      props: { chapters, activeChapterId: '413447' },
    });
    await nextTick();
    expect(wrapper.find('nav').exists()).toBe(true);
  });
});
