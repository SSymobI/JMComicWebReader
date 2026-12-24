import { describe, expect, it } from 'vitest';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  computeCoverCrop,
  FONT_STACK,
  layoutShareCard,
  truncateOneLine,
  wrapTitleLines,
} from '@/lib/share/cardLayout';

function measure(text: string, role: 'title' | 'author' | 'jm') {
  return text.length * (role === 'title'
    ? 56
    : 40);
}

describe('card constants and text utilities', () => {
  it('exports fixed dimensions and font stack', () => {
    expect(CARD_WIDTH).toBe(1080);
    expect(CARD_HEIGHT).toBe(1800);
    expect(FONT_STACK).toContain('PingFang SC');
    expect(FONT_STACK).toContain('Microsoft YaHei');
  });

  it('truncates one line to fit the width with an ellipsis', () => {
    expect(truncateOneLine('短文本', 100, text => text.length * 20)).toBe('短文本');
    const result = truncateOneLine('这是一个非常长的作者名称', 80, text => text.length * 20);
    expect(result).toBe('这是一…');
    expect(result.length * 20).toBeLessThanOrEqual(80);
    expect(truncateOneLine('abc', 0, text => text.length * 20)).toBe('');
    expect(truncateOneLine('abc', 5, () => 10)).toBe('…');
  });

  it('folds whitespace and wraps title greedily', () => {
    expect(wrapTitleLines('  第一行\n\n第二行   第三行  ', 1000, text => text.length * 20)).toEqual([
      '第一行 第二行 第三行',
    ]);
    expect(wrapTitleLines('abcdefghij', 60, text => text.length * 20)).toEqual(['abc', 'de…']);
    expect(wrapTitleLines('     ', 100, () => 10)).toEqual([]);
  });

  it('ellipsizes the last line only when content exceeds maxLines', () => {
    const result = wrapTitleLines('abcdefghijklmnopqrstuvwxyz', 60, text => text.length * 20, 2);
    expect(result).toHaveLength(2);
    expect(result[0]).toBe('abc');
    expect(result[1].endsWith('…')).toBe(true);
    expect(result[1]).toBe('de…');
    expect(wrapTitleLines('abcdef', 60, text => text.length * 20, 2)).toEqual(['abc', 'def']);
    expect(wrapTitleLines('abc', 60, text => text.length * 20, 0)).toEqual([]);
  });

  it('fits full-line ellipsis without exceeding width', () => {
    expect(truncateOneLine('abcdefghijklmnop', 840, text => text.length * 56)).toBe('abcdefghijklmn…');
  });
});

describe('layoutShareCard', () => {
  it('lays out default title and author with exact coordinates', () => {
    const layout = layoutShareCard({ albumId: '404884' }, measure);
    expect(layout.width).toBe(1080);
    expect(layout.height).toBe(1800);
    expect(layout.cover).toEqual({
      x: 240,
      y: 140,
      width: 600,
      height: 900,
      radius: 12,
    });
    expect(layout.title).toEqual({
      lines: ['未命名作品'],
      x: 540,
      y: 1120,
      lineHeight: 76,
      fontSize: 56,
      fontWeight: 700,
      color: '#111827',
    });
    expect(layout.author).toEqual({
      text: '未知作者',
      x: 540,
      y: 1232,
      lineHeight: 56,
      fontSize: 40,
      fontWeight: 500,
      color: '#374151',
    });
    expect(layout.jm).toEqual({
      text: 'JM404884',
      x: 540,
      y: 1312,
      lineHeight: 56,
      fontSize: 40,
      fontWeight: 600,
      color: '#4B5563',
    });
  });

  it('moves author and jm text down for a two-line title', () => {
    const layout = layoutShareCard({
      albumId: '123',
      title: 'abcdefghij'.repeat(4),
      author: '一二三四五六七八九十一二三四五六七八九十一二三四五',
    }, measure);
    expect(layout.title.lines).toHaveLength(2);
    expect(layout.title.lines[1].endsWith('…')).toBe(true);
    expect(layout.author.y).toBe(1120 + 2 * 76 + 36);
    expect(layout.author.text.endsWith('…')).toBe(true);
    expect(layout.author.text.length * 40).toBeLessThanOrEqual(840);
    expect(layout.jm.y).toBe(layout.author.y + 56 + 24);
    expect(layout.jm.text).toBe('JM123');
  });

  it('trims supplied title and author', () => {
    const layout = layoutShareCard({ albumId: '1', title: '  标题  ', author: '  作者  ' }, measure);
    expect(layout.title.lines).toEqual(['标题']);
    expect(layout.author.text).toBe('作者');
  });
});

describe('computeCoverCrop', () => {
  const box = { width: 600, height: 900 };

  it('crops landscape, portrait and square images around the center', () => {
    const landscape = computeCoverCrop(1200, 900, box);
    expect(landscape).toEqual({ sx: 300, sy: 0, sw: 600, sh: 900 });
    const portrait = computeCoverCrop(600, 1200, box);
    expect(portrait).toEqual({ sx: 0, sy: 150, sw: 600, sh: 900 });
    const square = computeCoverCrop(1000, 1000, box)!;
    expect(square.sw / square.sh).toBeCloseTo(2 / 3);
    expect(square.sx).toBeCloseTo(166.6667, 3);
    expect(square.sy).toBe(0);
  });

  it.each([
    [0, 100, box],
    [100, -1, box],
    [Number.NaN, 100, box],
    [100, Number.POSITIVE_INFINITY, box],
    [
      100,
      100,
      { width: 0, height: 100 },
    ],
    [
      100,
      100,
      { width: 100, height: -1 },
    ],
    [
      100,
      100,
      { width: Number.NaN, height: 100 },
    ],
  ])('returns null for invalid dimensions %j', (width, height, target) => {
    expect(computeCoverCrop(width, height, target)).toBeNull();
  });
});
