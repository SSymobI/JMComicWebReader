import type { AlbumDetail } from '@/types/jm';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ComicCover from '@/components/ComicCover.vue';

const album: AlbumDetail = {
  id: '404884',
  name: '测试漫画',
  authors: ['作者'],
  tags: [],
  description: '',
  likes: 0,
  views: 0,
  pageCount: 10,
  commentCount: 0,
  chapters: [
    {
      id: '404884',
      name: '第一话',
      sort: 1,
      index: 0,
    },
  ],
  isSingleChapter: true,
};

describe('comicCover', () => {
  it('renders the cover image with the canonical image URL and alt text', () => {
    const wrapper = mount(ComicCover, {
      props: { album, host: 'img.example.com' },
    });

    const image = wrapper.get('img');
    expect(image.attributes('src')).toBe('https://img.example.com/media/albums/404884.jpg');
    expect(image.attributes('alt')).toBe('测试漫画 封面');
    expect(image.classes()).toContain('object-cover');
  });

  it('replaces a failed image with the missing-cover placeholder', async () => {
    const wrapper = mount(ComicCover, {
      props: { album, host: 'img.example.com' },
    });

    await wrapper.get('img').trigger('error');

    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.text()).toContain('暂无封面');
  });
});
