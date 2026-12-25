import type { ReaderPageState } from '@/composables/useReaderPage';
import type { AlbumDetail, CachedChapter } from '@/types/jm';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { useReaderPage } from '@/composables/useReaderPage';
import { JmApiError } from '@/lib/jm/errors';

const mocks = vi.hoisted(() => ({
  jm: {
    loadChapter: vi.fn(),
    resolveAlbumByInput: vi.fn(),
    loadAlbum: vi.fn(),
    findCachedAlbumByChapter: vi.fn(),
  },
  history: {
    record: vi.fn(),
  },
}));

vi.mock('@/stores/jm', () => ({
  useJmStore: () => mocks.jm,
}));

vi.mock('@/stores/history', () => ({
  useHistoryStore: () => mocks.history,
}));

function makeChapter(
  photoId = '413446',
  albumId = '400222',
  name = '第一话',
): CachedChapter {
  return {
    photoId,
    albumId,
    name,
    images: ['00001.webp', '00002.webp'],
    scrambleId: 220980,
    scrambleFallback: false,
  };
}

function makeAlbum(
  id = '400222',
  chapters = [
    {
      id: '413446',
      name: '第一话',
      sort: 1,
      index: 0,
    },
  ],
  overrides: Partial<AlbumDetail> = {},
): AlbumDetail {
  return {
    id,
    name: '测试漫画',
    authors: ['作者'],
    tags: [],
    description: '',
    likes: 1,
    views: 2,
    pageCount: 2,
    commentCount: 3,
    chapters,
    isSingleChapter: chapters.length <= 1,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function mountReader(initialId = '413446') {
  const photoId = ref(initialId);
  let state!: ReaderPageState;
  const wrapper = mount(defineComponent({
    setup() {
      state = useReaderPage(photoId);
      return () => h('div');
    },
  }));
  return {
    wrapper,
    photoId,
    get state() {
      return state;
    },
  };
}

beforeEach(() => {
  mocks.jm.loadChapter.mockReset().mockResolvedValue(makeChapter());
  mocks.jm.resolveAlbumByInput.mockReset().mockResolvedValue({
    album: makeAlbum(),
    highlightChapterId: null,
  });
  mocks.jm.loadAlbum.mockReset().mockResolvedValue(makeAlbum());
  mocks.jm.findCachedAlbumByChapter.mockReset().mockReturnValue(null);
  mocks.history.record.mockReset();
  document.title = 'JM Reader';
});

describe('useReaderPage', () => {
  it('marks an invalid chapter id as not found without calling stores', async () => {
    const ctx = mountReader('abc');
    await flushPromises();

    expect(ctx.state.status.value).toBe('not_found');
    expect(ctx.state.albumStatus.value).toBe('not_found');
    expect(ctx.state.chapter.value).toBeNull();
    expect(ctx.state.album.value).toBeNull();
    expect(mocks.jm.loadChapter).not.toHaveBeenCalled();
    expect(mocks.jm.resolveAlbumByInput).not.toHaveBeenCalled();
    expect(mocks.jm.loadAlbum).not.toHaveBeenCalled();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(document.title).toBe('JM Reader');
  });

  it('loads chapter and album in parallel, updates titles and records history', async () => {
    const chapterDeferred = deferred<CachedChapter>();
    const albumDeferred = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    mocks.jm.loadChapter.mockReturnValue(chapterDeferred.promise);
    mocks.jm.resolveAlbumByInput.mockReturnValue(albumDeferred.promise);
    const ctx = mountReader();

    expect(ctx.state.status.value).toBe('loading');
    expect(ctx.state.albumStatus.value).toBe('loading');
    await nextTick();
    expect(document.title).toBe('正在加载章节… · JM Reader');
    expect(mocks.jm.loadChapter).toHaveBeenCalledWith('413446', {
      force: false,
      signal: expect.any(AbortSignal),
    });
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenCalledWith('413446', {
      force: false,
      signal: expect.any(AbortSignal),
    });

    const chapter = makeChapter();
    chapterDeferred.resolve(chapter);
    await flushPromises();
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.chapter.value).toBe(chapter);
    expect(document.title).toBe('第一话 · JM Reader');

    const album = makeAlbum();
    albumDeferred.resolve({ album, highlightChapterId: null });
    await flushPromises();

    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(ctx.state.album.value).toBe(album);
    expect(ctx.state.readerChapters.value).toEqual(album.chapters);
    expect(ctx.state.sidebarErrorCode.value).toBeNull();
    expect(mocks.jm.loadAlbum).not.toHaveBeenCalled();
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '测试漫画');
  });

  it('appends a missing current chapter to the sidebar album without mutating the source', async () => {
    const chapter = makeChapter('413447', '400222', '第二话');
    const baseAlbum = makeAlbum('400222', [
      {
        id: '413446',
        name: '第一话',
        sort: 1,
        index: 0,
      },
    ]);
    mocks.jm.loadChapter.mockResolvedValue(chapter);
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: baseAlbum,
      highlightChapterId: null,
    });
    const ctx = mountReader('413447');
    await flushPromises();

    expect(ctx.state.sidebarAlbum.value?.chapters).toEqual([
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
    ]);
    expect(ctx.state.sidebarAlbum.value?.isSingleChapter).toBe(false);
    expect(ctx.state.readerChapters.value).toHaveLength(2);
    expect(baseAlbum.chapters).toHaveLength(1);
    expect(ctx.state.sidebarAlbum.value).not.toBe(baseAlbum);
  });

  it('reuses a cached album across chapter switches without refetching or showing a loading sidebar', async () => {
    const album = makeAlbum('400222', [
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
    ]);
    mocks.jm.loadChapter.mockImplementation((id: string) => Promise.resolve(
      makeChapter(id, '400222', id === '413447'
        ? '第二话'
        : '第一话'),
    ));
    mocks.jm.findCachedAlbumByChapter.mockImplementation((id: string) => (
      album.chapters.some(chapter => chapter.id === id)
        ? album
        : null
    ));
    const ctx = mountReader('413446');

    expect(ctx.state.album.value).toBe(album);
    expect(ctx.state.albumStatus.value).toBe('ready');
    await flushPromises();
    expect(ctx.state.status.value).toBe('ready');
    expect(mocks.jm.resolveAlbumByInput).not.toHaveBeenCalled();
    expect(mocks.jm.loadAlbum).not.toHaveBeenCalled();

    ctx.photoId.value = '413447';
    await nextTick();
    expect(ctx.state.album.value).toBe(album);
    expect(ctx.state.albumStatus.value).toBe('ready');
    await flushPromises();

    expect(ctx.state.chapter.value?.photoId).toBe('413447');
    expect(ctx.state.album.value).toBe(album);
    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(mocks.jm.resolveAlbumByInput).not.toHaveBeenCalled();
    expect(mocks.jm.loadAlbum).not.toHaveBeenCalled();
  });

  it('keeps history and album status when the chapter fails but the album succeeds', async () => {
    mocks.jm.loadChapter.mockRejectedValue(new JmApiError('UNAVAILABLE', '失败'));
    const ctx = mountReader();
    await flushPromises();

    expect(ctx.state.status.value).toBe('unavailable');
    expect(ctx.state.chapter.value).toBeNull();
    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(ctx.state.album.value?.id).toBe('400222');
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '测试漫画');
  });

  it('keeps the chapter ready and exposes sidebar errors when album loading fails', async () => {
    mocks.jm.resolveAlbumByInput.mockRejectedValue(new JmApiError('UNAVAILABLE', '失败'));
    mocks.jm.loadAlbum.mockRejectedValue(new JmApiError('UNAVAILABLE', '失败'));
    const ctx = mountReader();
    await flushPromises();

    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.chapter.value?.photoId).toBe('413446');
    expect(ctx.state.albumStatus.value).toBe('unavailable');
    expect(ctx.state.album.value).toBeNull();
    expect(ctx.state.sidebarAlbum.value).toBeNull();
    expect(ctx.state.sidebarErrorCode.value).toBe('UNAVAILABLE');
    expect(mocks.history.record).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_FOUND', 'not_found'],
    ['UNAVAILABLE', 'unavailable'],
    ['STRUCTURE_ERROR', 'structure_error'],
    ['CHAPTER_EMPTY', 'chapter_empty'],
    ['INVALID_ID', 'unavailable'],
  ] as const)('maps chapter error %s to %s', async (code, expected) => {
    mocks.jm.loadChapter.mockRejectedValue(new JmApiError(code, '失败'));
    const ctx = mountReader();
    await flushPromises();

    expect(ctx.state.status.value).toBe(expected);
    expect(ctx.state.chapter.value).toBeNull();
    expect(ctx.state.albumStatus.value).toBe('ready');
  });

  it('uses loadAlbum when the chapter belongs to a different album than resolve returned', async () => {
    const chapter = makeChapter('413446', '400222');
    const finalAlbum = makeAlbum('400222', [
      {
        id: '413446',
        name: '第一话',
        sort: 1,
        index: 0,
      },
    ]);
    mocks.jm.loadChapter.mockResolvedValue(chapter);
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum('404884'),
      highlightChapterId: null,
    });
    mocks.jm.loadAlbum.mockResolvedValue(finalAlbum);
    const ctx = mountReader();
    await flushPromises();

    expect(mocks.jm.resolveAlbumByInput).toHaveBeenCalledTimes(1);
    expect(mocks.jm.loadAlbum).toHaveBeenCalledWith('400222', {
      force: false,
      signal: expect.any(AbortSignal),
    });
    expect(ctx.state.album.value).toBe(finalAlbum);
    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '测试漫画');
  });

  it('retries both chapter and album with force and recovers from errors', async () => {
    mocks.jm.loadChapter
      .mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'))
      .mockResolvedValueOnce(makeChapter());
    mocks.jm.resolveAlbumByInput
      .mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'))
      .mockResolvedValueOnce({
        album: makeAlbum(),
        highlightChapterId: null,
      });
    mocks.jm.loadAlbum
      .mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'));
    const ctx = mountReader();
    await flushPromises();
    expect(ctx.state.status.value).toBe('unavailable');
    expect(ctx.state.albumStatus.value).toBe('unavailable');

    await ctx.state.retryChapter();

    expect(mocks.jm.loadChapter).toHaveBeenCalledTimes(2);
    expect(mocks.jm.loadChapter).toHaveBeenLastCalledWith('413446', {
      force: true,
      signal: expect.any(AbortSignal),
    });
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenLastCalledWith('413446', {
      force: true,
      signal: expect.any(AbortSignal),
    });
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(ctx.state.chapter.value?.name).toBe('第一话');
    expect(ctx.state.album.value?.id).toBe('400222');
  });

  it('retryAlbum only retries album loading and records on success', async () => {
    mocks.jm.resolveAlbumByInput
      .mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'))
      .mockResolvedValueOnce({
        album: makeAlbum(),
        highlightChapterId: null,
      });
    mocks.jm.loadAlbum.mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'));
    const ctx = mountReader();
    await flushPromises();
    const chapterBefore = ctx.state.chapter.value;
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.albumStatus.value).toBe('unavailable');

    await ctx.state.retryAlbum();

    expect(mocks.jm.loadChapter).toHaveBeenCalledTimes(1);
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenCalledTimes(2);
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenLastCalledWith('413446', {
      force: true,
      signal: expect.any(AbortSignal),
    });
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.chapter.value).toBe(chapterBefore);
    expect(ctx.state.albumStatus.value).toBe('ready');
    expect(ctx.state.album.value?.id).toBe('400222');
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '测试漫画');
  });

  it('keeps the chapter intact when retryAlbum fails', async () => {
    mocks.jm.resolveAlbumByInput.mockRejectedValue(new JmApiError('UNAVAILABLE', '失败'));
    mocks.jm.loadAlbum.mockRejectedValue(new JmApiError('UNAVAILABLE', '失败'));
    const ctx = mountReader();
    await flushPromises();
    const chapterBefore = ctx.state.chapter.value;
    mocks.history.record.mockClear();

    await ctx.state.retryAlbum();

    expect(mocks.jm.loadChapter).toHaveBeenCalledTimes(1);
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.chapter.value).toBe(chapterBefore);
    expect(ctx.state.albumStatus.value).toBe('unavailable');
    expect(mocks.history.record).not.toHaveBeenCalled();
  });

  it('discards late responses after switching photo ids', async () => {
    const oldChapter = deferred<CachedChapter>();
    const newChapter = deferred<CachedChapter>();
    const oldAlbum = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    const newAlbum = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    mocks.jm.loadChapter.mockImplementation((id: string) => (
      id === '413446'
        ? oldChapter.promise
        : newChapter.promise
    ));
    mocks.jm.resolveAlbumByInput.mockImplementation((id: string) => (
      id === '413446'
        ? oldAlbum.promise
        : newAlbum.promise
    ));
    const ctx = mountReader('413446');
    const oldChapterSignal = mocks.jm.loadChapter.mock.calls[0]?.[1]?.signal as AbortSignal;

    ctx.photoId.value = '413447';
    await nextTick();
    expect(oldChapterSignal.aborted).toBe(true);

    newChapter.resolve(makeChapter('413447', '400222', '第二话'));
    newAlbum.resolve({
      album: makeAlbum('400222', [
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
      ]),
      highlightChapterId: null,
    });
    await flushPromises();
    oldChapter.resolve(makeChapter('413446', '400222', '旧章节'));
    oldAlbum.resolve({
      album: makeAlbum('404884'),
      highlightChapterId: null,
    });
    await flushPromises();

    expect(ctx.state.chapter.value?.photoId).toBe('413447');
    expect(ctx.state.chapter.value?.name).toBe('第二话');
    expect(ctx.state.album.value?.id).toBe('400222');
    expect(mocks.history.record).toHaveBeenCalledTimes(1);
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '测试漫画');
    await nextTick();
    expect(document.title).toBe('第二话 · JM Reader');
  });

  it('aborts both requests on unmount, ignores late results and restores the title', async () => {
    const chapterPending = deferred<CachedChapter>();
    const albumPending = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    mocks.jm.loadChapter.mockReturnValue(chapterPending.promise);
    mocks.jm.resolveAlbumByInput.mockReturnValue(albumPending.promise);
    const ctx = mountReader();
    const chapterSignal = mocks.jm.loadChapter.mock.calls[0]?.[1]?.signal as AbortSignal;
    const albumSignal = mocks.jm.resolveAlbumByInput.mock.calls[0]?.[1]?.signal as AbortSignal;

    ctx.wrapper.unmount();
    expect(chapterSignal.aborted).toBe(true);
    expect(albumSignal.aborted).toBe(true);

    chapterPending.resolve(makeChapter());
    albumPending.resolve({
      album: makeAlbum(),
      highlightChapterId: null,
    });
    await flushPromises();

    expect(ctx.state.status.value).toBe('loading');
    expect(ctx.state.chapter.value).toBeNull();
    expect(ctx.state.album.value).toBeNull();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(document.title).toBe('JM Reader');
  });
});
