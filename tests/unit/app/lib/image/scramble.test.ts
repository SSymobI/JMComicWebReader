import { describe, expect, it, vi } from 'vitest';
import { md5Hex } from '#shared/jm/crypto';
import { drawScrambled } from '@/lib/image/renderScramble';
import { buildStripPlan, getNum } from '@/lib/image/scramble';

describe('getNum', () => {
  it('uses the filename stem and the last hex character code point modulo x', () => {
    expect(getNum(220980, 404884, '00001.webp')).toBe(16);
    const expected = (md5Hex('40000000001').at(-1)!.charCodeAt(0) % 10) * 2 + 2;
    expect(getNum(220980, 400000, '00001.webp')).toBe(expected);
    const expected8 = (md5Hex('42192600001').at(-1)!.charCodeAt(0) % 8) * 2 + 2;
    expect(getNum(220980, 421926, '00001.webp')).toBe(expected8);
  });

  it('ignores the filename extension when choosing the strip count', () => {
    expect(getNum(220980, 404884, '00001.png')).toBe(getNum(220980, 404884, '00001.webp'));
    expect(getNum(220980, 404884, 'extra.00001.webp')).toBe(
      (md5Hex('404884extra.00001').at(-1)!.charCodeAt(0) % 10) * 2 + 2,
    );
  });

  it('handles gif, thresholds and invalid inputs', () => {
    expect(getNum(220980, 404884, '00001.GIF')).toBe(0);
    expect(getNum(220980, 404884, 'a.gif')).toBe(0);
    expect(getNum(500000, 404884, '00001.webp')).toBe(0);
    expect(getNum(220980, 268849, '00001.webp')).toBe(10);
    expect(getNum(220980, 268850, '00001.webp')).toBe(
      (md5Hex('26885000001').at(-1)!.charCodeAt(0) % 10) * 2 + 2,
    );
    expect(getNum(Number.NaN, 404884, '00001.webp')).toBe(0);
    expect(getNum(220980, 'abc', '00001.webp')).toBe(0);
    expect(getNum(Number.POSITIVE_INFINITY, 404884, '00001.webp')).toBe(0);
  });
});

describe('buildStripPlan', () => {
  it('builds exact strips for divisible height', () => {
    expect(buildStripPlan(1000, 10)).toEqual(
      Array.from({ length: 10 }, (_, index) => ({
        srcY: 1000 - 100 * (index + 1),
        srcH: 100,
        dstY: index * 100,
      })),
    );
  });

  it('handles remainder and covers the complete source and destination heights', () => {
    const plan = buildStripPlan(1003, 10);
    expect(plan).toHaveLength(10);
    expect(plan[0]).toEqual({ srcY: 900, srcH: 103, dstY: 0 });
    expect(plan[1]).toEqual({ srcY: 800, srcH: 100, dstY: 103 });
    const sourceRanges = plan.map(item => [item.srcY, item.srcY + item.srcH]).sort((a, b) => a[0] - b[0]);
    expect(sourceRanges[0][0]).toBe(0);
    expect(sourceRanges.at(-1)![1]).toBe(1003);
    for (let index = 1; index < sourceRanges.length; index++) {
      expect(sourceRanges[index][0]).toBe(sourceRanges[index - 1][1]);
    }
    const destinationRanges = plan.map(item => [item.dstY, item.dstY + item.srcH]).sort((a, b) => a[0] - b[0]);
    expect(destinationRanges[0][0]).toBe(0);
    expect(destinationRanges.at(-1)![1]).toBe(1003);
  });

  it('keeps zero-height strips in tiny images and validates inputs', () => {
    const plan = buildStripPlan(5, 10);
    expect(plan).toHaveLength(10);
    expect(plan[0]).toEqual({ srcY: 0, srcH: 5, dstY: 0 });
    expect(plan[1]).toEqual({ srcY: 0, srcH: 0, dstY: 5 });
    expect(buildStripPlan(0, 10)).toEqual([]);
    expect(buildStripPlan(-1, 10)).toEqual([]);
    expect(buildStripPlan(100, 0)).toEqual([]);
    expect(buildStripPlan(100.5, 10)).toEqual([]);
    expect(buildStripPlan(100, 2.5)).toEqual([]);
    expect(buildStripPlan(100, Number.NaN)).toEqual([]);
  });
});

describe('drawScrambled', () => {
  it('draws each non-empty strip in plan order', () => {
    const drawImage = vi.fn();
    const source = {} as CanvasImageSource;
    const plan = drawScrambled({ drawImage }, source, 800, 1003, 10);
    expect(plan).toHaveLength(10);
    expect(drawImage).toHaveBeenCalledTimes(10);
    expect(drawImage).toHaveBeenNthCalledWith(1, source, 0, 900, 800, 103, 0, 0, 800, 103);
    expect(drawImage).toHaveBeenNthCalledWith(2, source, 0, 800, 800, 100, 0, 103, 800, 100);
  });

  it('skips empty strips and does nothing when num is zero', () => {
    const drawImage = vi.fn();
    const source = {} as CanvasImageSource;
    expect(drawScrambled({ drawImage }, source, 800, 5, 10)).toHaveLength(10);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0, 800, 5, 0, 0, 800, 5);

    drawImage.mockClear();
    expect(drawScrambled({ drawImage }, source, 800, 100, 0)).toEqual([]);
    expect(drawImage).not.toHaveBeenCalled();
  });
});
