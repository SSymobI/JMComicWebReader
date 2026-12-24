import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHistoryStore } from '@/stores/history';

const mocks = vi.hoisted(() => ({
  loadHistory: vi.fn(),
  saveHistory: vi.fn(),
}));

vi.mock('@/lib/history/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/history/storage')>();
  return {
    ...actual,
    loadHistory: mocks.loadHistory,
    saveHistory: mocks.saveHistory,
  };
});

beforeEach(() => {
  mocks.loadHistory.mockReset().mockReturnValue([]);
  mocks.saveHistory.mockReset().mockReturnValue(true);
  setActivePinia(createPinia());
});

describe('useHistoryStore', () => {
  it('initializes only once and keeps in-memory entries on later init calls', () => {
    const initial = [
      { jmId: '400222', name: '旧记录', visitedAt: 100 },
    ];
    mocks.loadHistory.mockReturnValue(initial);
    const store = useHistoryStore();
    expect(store.initialized).toBe(false);
    store.init();
    expect(store.initialized).toBe(true);
    expect(store.entries).toEqual(initial);
    mocks.loadHistory.mockReturnValue([]);
    store.init();
    expect(mocks.loadHistory).toHaveBeenCalledTimes(1);
    expect(store.entries).toEqual(initial);
  });

  it('loads existing history before recording when not initialized yet', () => {
    mocks.loadHistory.mockReturnValue([
      { jmId: '400222', name: '旧记录', visitedAt: 100 },
    ]);
    const store = useHistoryStore();
    store.record('404884', ' 新漫画 ', 200);
    expect(mocks.loadHistory).toHaveBeenCalledTimes(1);
    expect(store.initialized).toBe(true);
    expect(store.entries).toEqual([
      { jmId: '404884', name: '新漫画', visitedAt: 200 },
      { jmId: '400222', name: '旧记录', visitedAt: 100 },
    ]);
    expect(mocks.saveHistory).toHaveBeenCalledWith(store.entries);
  });

  it('ignores invalid ids and blank names', () => {
    const store = useHistoryStore();
    store.record('0', '名称', 100);
    store.record('0404884', '名称', 100);
    store.record('404884', '   ', 100);
    expect(store.entries).toEqual([]);
    expect(mocks.saveHistory).not.toHaveBeenCalled();
  });

  it('removes and clears entries while persisting each change', () => {
    mocks.loadHistory.mockReturnValue([
      { jmId: '404884', name: '新漫画', visitedAt: 200 },
      { jmId: '400222', name: '旧记录', visitedAt: 100 },
    ]);
    const store = useHistoryStore();
    store.init();
    store.remove('404884');
    expect(store.entries).toEqual([
      { jmId: '400222', name: '旧记录', visitedAt: 100 },
    ]);
    expect(mocks.saveHistory).toHaveBeenLastCalledWith(store.entries);
    store.clear();
    expect(store.entries).toEqual([]);
    expect(mocks.saveHistory).toHaveBeenLastCalledWith([]);
  });

  it('keeps memory changes when persistence fails or throws', () => {
    mocks.loadHistory.mockReturnValue([]);
    mocks.saveHistory.mockReturnValue(false);
    const store = useHistoryStore();
    store.record('404884', '新漫画', 200);
    expect(store.entries).toEqual([
      { jmId: '404884', name: '新漫画', visitedAt: 200 },
    ]);

    mocks.saveHistory.mockImplementationOnce(() => {
      throw new Error('quota exceeded');
    });
    expect(() => store.record('413446', '另一本', 300)).not.toThrow();
    expect(store.entries[0]?.jmId).toBe('413446');
  });
});
