import type { Chapter } from '@/types/jm';
import { describe, expect, it } from 'vitest';
import { buildChapterNav } from '@/lib/reader/chapterNav';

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

describe('buildChapterNav', () => {
  it('returns an empty navigation for no chapters', () => {
    expect(buildChapterNav([], '413446')).toEqual({
      hasMultiple: false,
      currentIndex: -1,
      prev: null,
      next: null,
    });
  });

  it('hides previous and next navigation for a single chapter', () => {
    expect(buildChapterNav([chapters[0]!], '413446')).toEqual({
      hasMultiple: false,
      currentIndex: 0,
      prev: null,
      next: null,
    });
  });

  it('returns the next chapter at the start', () => {
    expect(buildChapterNav(chapters, '413446')).toEqual({
      hasMultiple: true,
      currentIndex: 0,
      prev: null,
      next: chapters[1],
    });
  });

  it('returns both neighbors in the middle', () => {
    expect(buildChapterNav(chapters, '413447')).toEqual({
      hasMultiple: true,
      currentIndex: 1,
      prev: chapters[0],
      next: chapters[2],
    });
  });

  it('returns the previous chapter at the end', () => {
    expect(buildChapterNav(chapters, '413448')).toEqual({
      hasMultiple: true,
      currentIndex: 2,
      prev: chapters[1],
      next: null,
    });
  });

  it('returns no neighbors when the current chapter is absent', () => {
    expect(buildChapterNav(chapters, '999999')).toEqual({
      hasMultiple: true,
      currentIndex: -1,
      prev: null,
      next: null,
    });
  });
});
