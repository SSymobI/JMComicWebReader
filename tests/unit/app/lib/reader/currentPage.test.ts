import { describe, expect, it } from 'vitest';
import { pickCurrentPage } from '@/lib/reader/currentPage';

const pages = [
  { pageNumber: 1, top: 0, bottom: 300 },
  { pageNumber: 2, top: 300, bottom: 700 },
  { pageNumber: 3, top: 700, bottom: 1000 },
];

describe('pickCurrentPage', () => {
  it('returns the page crossed by the reference line', () => {
    expect(pickCurrentPage(pages, 120)).toBe(1);
    expect(pickCurrentPage(pages, 500)).toBe(2);
    expect(pickCurrentPage(pages, 900)).toBe(3);
  });

  it('returns the nearest page when the line falls in a gap', () => {
    const withGap = [
      { pageNumber: 1, top: 0, bottom: 100 },
      { pageNumber: 2, top: 120, bottom: 300 },
    ];
    expect(pickCurrentPage(withGap, 104)).toBe(1);
    expect(pickCurrentPage(withGap, 118)).toBe(2);
  });

  it('returns the nearest edge page outside the rendered range and null for empty input', () => {
    expect(pickCurrentPage(pages, -20)).toBe(1);
    expect(pickCurrentPage(pages, 1200)).toBe(3);
    expect(pickCurrentPage([], 100)).toBeNull();
  });

  it('normalizes inverted coordinates', () => {
    expect(pickCurrentPage([
      { pageNumber: 4, top: 200, bottom: 100 },
    ], 150)).toBe(4);
  });
});
