import { describe, expect, it } from 'vitest';
import { JmApiError } from '@/lib/jm/errors';
import {
  normalizeAlbum,
  normalizeChapter,
  normalizeSetting,
  parseNonNegativeInt,
} from '@/lib/jm/normalize';

describe('parseNonNegativeInt', () => {
  it.each([
    [12, 12],
    [12.9, 12],
    [' 1,234 ', 1234],
    ['1 234', 1234],
    ['12.8', 12],
    [0, 0],
    ['0', 0],
  ])('parses %j', (value, expected) => {
    expect(parseNonNegativeInt(value)).toBe(expected);
  });

  it.each([
    -1,
    '-1',
    'abc',
    null,
    undefined,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    {},
    '1,2,a',
  ])(
    'returns zero for %j',
    (value) => {
      expect(parseNonNegativeInt(value)).toBe(0);
    },
  );
});

describe('normalizeAlbum', () => {
  it('maps fields, cleans lists, sorts and deduplicates chapters', () => {
    const album = normalizeAlbum({
      id: 400222,
      name: ' 测试本子 ',
      author: [' 作者甲 ', '作者乙 作者甲', '', 12],
      tags: 'tag-a, tag-b tag-a',
      description: '  第一行\n第二行  ',
      likes: '1,234',
      total_views: ' 9,876 ',
      total_photos: 12.8,
      comment_total: 'bad',
      series: [
        { id: 413448, name: ' 第二话 ', sort: 2 },
        { id: '413446', name: '', sort: 1 },
        { id: '413446', name: '重复章节', sort: 0 },
        { id: 'bad', name: '忽略', sort: 0 },
        null,
        { id: '413447', name: 123, sort: '2' },
      ],
    });

    expect(album).toEqual({
      id: '400222',
      name: '测试本子',
      authors: ['作者甲', '作者乙'],
      tags: ['tag-a', 'tag-b'],
      description: '第一行\n第二行',
      likes: 1234,
      views: 9876,
      pageCount: 12,
      commentCount: 0,
      chapters: [
        {
          id: '413446',
          name: '重复章节',
          sort: 0,
          index: 0,
        },
        {
          id: '413447',
          name: '第2话',
          sort: 2,
          index: 1,
        },
        {
          id: '413448',
          name: '第二话',
          sort: 2,
          index: 2,
        },
      ],
      isSingleChapter: false,
    });
  });

  it('sorts same sort by numeric id and keeps first duplicate after sorting', () => {
    const album = normalizeAlbum({
      id: '400222',
      name: '本子',
      series: [
        { id: '20', name: '二十', sort: 0 },
        { id: '10', name: '十', sort: 0 },
        { id: '10', name: '另一个十', sort: 1 },
      ],
    });
    expect(album.chapters).toEqual([
      {
        id: '10',
        name: '十',
        sort: 0,
        index: 0,
      },
      {
        id: '20',
        name: '二十',
        sort: 0,
        index: 1,
      },
    ]);
  });

  it('uses requested id and synthesizes a chapter when series is empty', () => {
    const album = normalizeAlbum({
      name: '单本',
      author: 'a b',
      tags: null,
      description: 1,
    }, '404884');
    expect(album).toEqual({
      id: '404884',
      name: '单本',
      authors: ['a', 'b'],
      tags: [],
      description: '',
      likes: 0,
      views: 0,
      pageCount: 0,
      commentCount: 0,
      chapters: [
        {
          id: '404884',
          name: '单本',
          sort: 1,
          index: 0,
        },
      ],
      isSingleChapter: true,
    });
  });

  it('treats non-array author and tags as empty', () => {
    const album = normalizeAlbum({
      id: '1',
      name: 'x',
      author: 5,
      tags: { a: 1 },
      series: [],
    });
    expect(album.authors).toEqual([]);
    expect(album.tags).toEqual([]);
  });

  it.each([
    [null, undefined],
    [[], undefined],
    [
      { id: '1', name: '   ' },
      undefined,
    ],
    [
      { id: 'bad', name: 'x' },
      undefined,
    ],
    [
      { name: 'x' },
      'bad',
    ],
    [
      { id: '1', name: 'x', series: null },
      undefined,
    ],
    [
      { id: '1', name: 'x', series: 'bad' },
      undefined,
    ],
    [
      { id: '1', name: 12 },
      undefined,
    ],
  ])('throws structure error for invalid album %j', (raw, requestedId) => {
    expect(() => normalizeAlbum(raw, requestedId)).toThrow(JmApiError);
    try {
      normalizeAlbum(raw, requestedId);
    }
    catch (error) {
      expect((error as JmApiError).code).toBe('STRUCTURE_ERROR');
    }
  });
});

describe('normalizeChapter', () => {
  it('maps multi-chapter and single-book fields', () => {
    expect(
      normalizeChapter(
        {
          id: 413446,
          series_id: '400222',
          name: ' 第一话 ',
          images: [' 00001.webp ', '', 2, ' 00002.jpg'],
        },
        '999',
      ),
    ).toEqual({
      photoId: '413446',
      albumId: '400222',
      name: '第一话',
      images: ['00001.webp', '00002.jpg'],
    });

    for (const seriesId of [undefined, null, '', 0, '0']) {
      expect(
        normalizeChapter({
          id: '413446',
          series_id: seriesId,
          images: ['a.webp'],
        }, '413446'),
      ).toEqual({
        photoId: '413446',
        albumId: '413446',
        name: '章节 413446',
        images: ['a.webp'],
      });
    }
    expect(
      normalizeChapter({
        id: '413446',
        series_id: '413446',
        name: '',
        images: ['a.webp'],
      }, '413446').albumId,
    ).toBe('413446');
  });

  it('uses requested id when raw id is absent', () => {
    expect(normalizeChapter({
      images: ['a.webp'],
    }, '413446').photoId).toBe('413446');
  });

  it('throws CHAPTER_EMPTY when images are empty or all invalid', () => {
    for (const images of [
      [],
      ['', '  ', 1, null],
    ]) {
      try {
        normalizeChapter({ id: '1', images }, '1');
        throw new Error('expected failure');
      }
      catch (error) {
        expect(error).toBeInstanceOf(JmApiError);
        expect((error as JmApiError).code).toBe('CHAPTER_EMPTY');
      }
    }
  });

  it.each([
    null,
    [],
    { id: '1', images: 'bad' },
    {
      id: '1',
      series_id: 'bad',
      images: ['a'],
    },
    {
      id: '1',
      images: ['a'],
      name: 12,
    },
  ])('throws STRUCTURE_ERROR for %j', (raw) => {
    try {
      normalizeChapter(raw, '1');
      throw new Error('expected failure');
    }
    catch (error) {
      expect(error).toBeInstanceOf(JmApiError);
      expect((error as JmApiError).code).toBe('STRUCTURE_ERROR');
    }
  });

  it('throws STRUCTURE_ERROR when neither id nor requested id is valid', () => {
    expect(() => normalizeChapter({
      images: ['a'],
    }, 'bad')).toThrow(JmApiError);
  });
});

describe('normalizeSetting', () => {
  it('extracts host and version from nested model_data', () => {
    expect(
      normalizeSetting({
        model_data: {
          img_host: 'https://CDN-MSP.Example.com/path/?x=1',
          jm3_version: 123,
        },
      }),
    ).toEqual({ imgHost: 'cdn-msp.example.com', appVersion: '123' });
  });

  it.each([
    [
      { img_host: 'cdn.example.com/', jm3_version: '2.0' },
      'cdn.example.com',
      '2.0',
    ],
    [
      { img_host: 'http://cdn.example.com:8080/path', jm3_version: '' },
      'cdn.example.com',
      null,
    ],
    [
      { img_host: '/bad', jm3_version: Number.NaN },
      null,
      null,
    ],
    [null, null, null],
    ['bad', null, null],
  ])('normalizes %j safely', (raw, imgHost, appVersion) => {
    expect(normalizeSetting(raw)).toEqual({ imgHost, appVersion });
  });
});
