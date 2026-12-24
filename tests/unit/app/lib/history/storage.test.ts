import type { HistoryEntry } from '~/types/jm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_KEY } from '#shared/jm/constants';
import {
  formatVisitedAt,
  loadHistory,
  removeHistory,
  sanitizeHistory,
  saveHistory,
  upsertHistory,
} from '@/lib/history/storage';

function entry(id: string, visitedAt: number, name = `漫画${id}`): HistoryEntry {
  return { jmId: id, name, visitedAt };
}

function memoryStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: vi.fn((key: string) => (key === HISTORY_KEY
      ? value
      : null)),
    setItem: vi.fn((key: string, next: string) => {
      if (key === HISTORY_KEY) {
        value = next;
      }
    }),
    value: () => value,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sanitizeHistory', () => {
  it('filters, deduplicates latest, sorts descending and trims names', () => {
    const result = sanitizeHistory([
      entry('20', 100, ' 旧记录 '),
      entry('10', 300, ' 保留 '),
      entry('20', 400, ' 新记录 '),
      entry('10', 200, '更旧'),
      { jmId: 'bad', name: '非法', visitedAt: 500 },
      { jmId: '30', name: '   ', visitedAt: 500 },
      { jmId: '31', name: '非法时间', visitedAt: Number.POSITIVE_INFINITY },
      { jmId: '32', name: '零时间', visitedAt: 0 },
      null,
      [],
    ]);
    expect(result).toEqual([
      { jmId: '20', name: '新记录', visitedAt: 400 },
      { jmId: '10', name: '保留', visitedAt: 300 },
    ]);
  });

  it('sorts ties by jmId ascending and keeps the first duplicate on equal timestamps', () => {
    expect(sanitizeHistory([
      entry('20', 100, 'first'),
      entry('10', 100, 'ten'),
      entry('20', 100, 'second'),
    ])).toEqual([
      { jmId: '10', name: 'ten', visitedAt: 100 },
      { jmId: '20', name: 'first', visitedAt: 100 },
    ]);
  });

  it('returns empty for non-arrays', () => {
    expect(sanitizeHistory(null)).toEqual([]);
    expect(sanitizeHistory('bad')).toEqual([]);
    expect(sanitizeHistory({})).toEqual([]);
  });

  it('keeps only the newest 50 entries', () => {
    const entries = Array.from({ length: 55 }, (_, index) => entry(String(index + 1), index + 1));
    const result = sanitizeHistory(entries);
    expect(result).toHaveLength(50);
    expect(result[0].jmId).toBe('55');
    expect(result.at(-1)!.jmId).toBe('6');
  });
});

describe('loadHistory', () => {
  it('loads and sanitizes using the default localStorage', () => {
    const storage = memoryStorage(JSON.stringify([
      entry('404884', 100),
      { jmId: 'bad', name: 'x', visitedAt: 1 },
    ]));
    vi.stubGlobal('localStorage', storage);
    expect(loadHistory()).toEqual([
      entry('404884', 100),
    ]);
  });

  it.each([undefined, null])('handles missing storage %j', (storage) => {
    vi.stubGlobal('localStorage', storage);
    expect(loadHistory()).toEqual([]);
  });

  it.each(['not json', '{}', 'null', '"bad"'])('handles corrupted value %s', (raw) => {
    const storage = memoryStorage(raw);
    expect(loadHistory(storage)).toEqual([]);
  });

  it('handles storage and getter exceptions', () => {
    expect(loadHistory({
      getItem: () => { throw new Error('denied'); },
      setItem: vi.fn(),
    })).toEqual([]);
    const getter = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('security');
    });
    expect(loadHistory()).toEqual([]);
    getter.mockRestore();
  });
});

describe('saveHistory', () => {
  it('sanitizes written entries', () => {
    const storage = memoryStorage();
    expect(saveHistory([
      entry('2', 200),
      entry('1', 100),
      { jmId: 'bad', name: 'x', visitedAt: 1 },
    ], storage)).toBe(true);
    expect(storage.setItem).toHaveBeenCalledWith(
      HISTORY_KEY,
      JSON.stringify([
        entry('2', 200),
        entry('1', 100),
      ]),
    );
  });

  it('returns false on quota, setter or missing storage failures', () => {
    expect(saveHistory([], {
      getItem: vi.fn(),
      setItem: () => { throw new Error('quota'); },
    })).toBe(false);
    expect(saveHistory([], null)).toBe(false);
    const getter = vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('security');
    });
    expect(saveHistory([])).toBe(false);
    getter.mockRestore();
  });
});

describe('history mutations', () => {
  it('upserts, moves to newest, trims name and truncates', () => {
    const initial = [
      entry('1', 100, 'old'),
      entry('2', 200),
    ];
    expect(upsertHistory(initial, { jmId: '1', name: '  new  ', visitedAt: 300 })[0]).toEqual({
      jmId: '1',
      name: 'new',
      visitedAt: 300,
    });
    const many = Array.from({ length: 50 }, (_, index) => entry(String(index + 1), index + 1));
    const updated = upsertHistory(many, entry('99', 1000));
    expect(updated).toHaveLength(50);
    expect(updated[0].jmId).toBe('99');
    expect(updated.some(item => item.jmId === '1')).toBe(false);
  });

  it('removes one id and leaves others untouched', () => {
    const entries = [
      entry('1', 200),
      entry('2', 100),
    ];
    expect(removeHistory(entries, '1')).toEqual([
      entry('2', 100),
    ]);
    expect(removeHistory(entries, '99')).toEqual(entries);
  });
});

describe('formatVisitedAt', () => {
  it('formats local time with zero padding', () => {
    expect(formatVisitedAt(new Date(2026, 0, 2, 3, 4).getTime())).toBe('2026-01-02 03:04');
    expect(formatVisitedAt(new Date(2026, 11, 24, 23, 59).getTime())).toBe('2026-12-24 23:59');
  });

  it.each([
    0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_VALUE,
  ])(
    'returns empty for invalid timestamp %s',
    (value) => {
      expect(formatVisitedAt(value)).toBe('');
    },
  );
});
