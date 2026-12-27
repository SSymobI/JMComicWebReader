import type { Chapter } from '@/types/jm';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReaderToolbar from '@/components/ReaderToolbar.vue';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
}));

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

function mountToolbar(
  photoId = '413447',
  infoOpen = false,
  items = chapters,
  currentPage = 1,
  totalPages = 0,
) {
  return mount(ReaderToolbar, {
    props: {
      albumId: '400222',
      photoId,
      chapterName: items.find(item => item.id === photoId)?.name ?? '章节',
      chapters: items,
      infoOpen,
      currentPage,
      totalPages,
    },
  });
}

beforeEach(() => {
  mocks.push.mockReset();
});

describe('readerToolbar', () => {
  it('renders the toolbar landmark, cover link and truncated chapter title', () => {
    const wrapper = mountToolbar();

    expect(wrapper.get('header').attributes('role')).toBe('toolbar');
    const back = wrapper.get('a');
    expect(back.text()).toBe('返回封面');
    expect(back.attributes('href')).toBe('/album/400222?chapter=413447');
    const title = wrapper.get('.reader-toolbar__title');
    expect(title.text()).toBe('第二话');
    expect(title.attributes('title')).toBe('第二话');
  });

  it('navigates with previous, next and the chapter selector for multiple chapters', async () => {
    const wrapper = mountToolbar();
    const select = wrapper.get('select[aria-label="选择章节"]');
    expect(select.findAll('option').map(option => option.attributes('value'))).toEqual([
      '413446',
      '413447',
      '413448',
    ]);

    const previous = wrapper.findAll('button').find(button => button.text() === '上一话');
    const next = wrapper.findAll('button').find(button => button.text() === '下一话');
    expect(previous?.attributes('disabled')).toBeUndefined();
    expect(next?.attributes('disabled')).toBeUndefined();

    await previous!.trigger('click');
    await next!.trigger('click');
    await select.setValue('413448');

    expect(mocks.push).toHaveBeenNthCalledWith(1, '/read/413446');
    expect(mocks.push).toHaveBeenNthCalledWith(2, '/read/413448');
    expect(mocks.push).toHaveBeenNthCalledWith(3, '/read/413448');
  });

  it('disables boundary navigation controls', () => {
    const first = mountToolbar('413446');
    const firstPrevious = first.findAll('button').find(button => button.text() === '上一话');
    expect(firstPrevious?.attributes('disabled')).toBeDefined();

    const last = mountToolbar('413448');
    const lastNext = last.findAll('button').find(button => button.text() === '下一话');
    expect(lastNext?.attributes('disabled')).toBeDefined();
  });

  it('hides chapter navigation and selector for a single chapter', () => {
    const wrapper = mountToolbar('413446', false, [chapters[0]!]);

    expect(wrapper.find('select').exists()).toBe(false);
    expect(wrapper.findAll('button').some(button => (
      button.text() === '上一话' || button.text() === '下一话'
    ))).toBe(false);
    expect(wrapper.text()).toContain('漫画信息');
  });

  it('emits openInfo and reflects its expanded state', async () => {
    const wrapper = mountToolbar('413446', false, [chapters[0]!]);
    const info = wrapper.findAll('button').find(button => button.text() === '漫画信息');

    expect(info).toBeDefined();
    expect(info!.attributes('aria-expanded')).toBe('false');
    expect(info!.attributes('aria-controls')).toBe('comic-sidebar');

    await info!.trigger('click');
    expect(wrapper.emitted('openInfo')).toHaveLength(1);

    await wrapper.setProps({ infoOpen: true });
    expect(info!.attributes('aria-expanded')).toBe('true');
  });

  it('shows and clamps the current chapter page counter', async () => {
    const wrapper = mountToolbar('413447', false, chapters, 3, 24);
    const counter = wrapper.get('.reader-toolbar__counter');
    expect(counter.text()).toBe('第 3 / 24 页');
    expect(counter.attributes('aria-label')).toBe('第 3 页，共 24 页');

    await wrapper.setProps({ currentPage: 30 });
    expect(wrapper.get('.reader-toolbar__counter').text()).toBe('第 24 / 24 页');

    await wrapper.setProps({ totalPages: 0 });
    expect(wrapper.find('.reader-toolbar__counter').exists()).toBe(false);
  });

  it('swaps the mobile positions of the info button and page counter', () => {
    const wrapper = mountToolbar('413447', false, chapters, 3, 24);
    const info = wrapper.get('.reader-toolbar__info');
    const nav = wrapper.get('.reader-toolbar__nav');
    const slot = wrapper.get('.reader-toolbar__counter-slot');

    expect(info.classes()).toEqual(expect.arrayContaining(['order-3', 'ml-auto', 'lg:hidden']));
    expect(nav.classes()).toEqual(expect.arrayContaining(['order-4', 'lg:order-none']));
    expect(slot.classes()).toEqual(expect.arrayContaining([
      'order-5',
      'my-1',
      'basis-full',
      'justify-center',
      'lg:contents',
    ]));
    expect(slot.classes()).not.toContain('justify-end');
    const counter = slot.get('.reader-toolbar__counter');
    expect(counter.text()).toBe('第 3 / 24 页');
    expect(counter.classes()).toEqual(expect.arrayContaining(['tabular-nums', 'text-reader-text']));
    for (const removedClass of [
      'rounded-md',
      'border',
      'border-reader-border',
      'bg-reader-control',
      'px-2.5',
      'py-1.5',
      'min-h-9',
    ]) {
      expect(counter.classes()).not.toContain(removedClass);
    }
  });
});
