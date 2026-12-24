import type { AlbumPageState } from '@/composables/useAlbumPage';
import type { AlbumDetail } from '@/types/jm';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { useAlbumPage } from '@/composables/useAlbumPage';
import { JmApiError } from '@/lib/jm/errors';

const mocks = vi.hoisted(() => ({
  router: {
    replace: vi.fn(),
    currentRoute: {
      value: {
        path: '/',
        query: {} as Record<string, string>,
      },
    },
  },
  jm: {
    ensureConfig: vi.fn(),
    resolveAlbumByInput: vi.fn(),
  },
  history: {
    record: vi.fn(),
  },
}));

vi.mock('vue-router', () => ({
  useRouter: () => mocks.router,
}));

vi.mock('@/stores/jm', () => ({
  useJmStore: () => mocks.jm,
}));

vi.mock('@/stores/history', () => ({
  useHistoryStore: () => mocks.history,
}));

function makeAlbum(id = '404884', name = '测试漫画'): AlbumDetail {
  return {
    id,
    name,
    authors: ['作者'],
    tags: ['标签'],
    description: '简介',
    likes: 1,
    views: 2,
    pageCount: 2,
    commentCount: 3,
    chapters: [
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
    ],
    isSingleChapter: false,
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

function mountAlbum(albumId = '404884', chapterQuery?: string) {
  const id = ref(albumId);
  const query = ref<string | undefined>(chapterQuery);
  let state!: AlbumPageState;
  const wrapper = mount(defineComponent({
    setup() {
      state = useAlbumPage(id, query);
      return () => h('div');
    },
  }));
  return {
    wrapper,
    id,
    query,
    get state() {
      return state;
    },
  };
}

beforeEach(() => {
  mocks.router.replace.mockReset().mockResolvedValue(undefined);
  mocks.router.currentRoute.value = { path: '/', query: {} };
  mocks.jm.ensureConfig.mockReset().mockResolvedValue({});
  mocks.jm.resolveAlbumByInput.mockReset();
  mocks.history.record.mockReset();
  document.title = 'JM Reader';
});

describe('useAlbumPage', () => {
  it('marks an invalid album id as not found without calling stores or history', async () => {
    const ctx = mountAlbum('abc');
    await flushPromises();

    expect(ctx.state.status.value).toBe('not_found');
    expect(ctx.state.album.value).toBeNull();
    expect(ctx.state.highlightChapterId.value).toBeNull();
    expect(mocks.jm.ensureConfig).not.toHaveBeenCalled();
    expect(mocks.jm.resolveAlbumByInput).not.toHaveBeenCalled();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(document.title).toBe('JM Reader');
  });

  it('loads an album, records history, normalizes the route and updates the title', async () => {
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum(),
      highlightChapterId: null,
    });
    const ctx = mountAlbum();

    expect(ctx.state.status.value).toBe('loading');
    expect(mocks.jm.ensureConfig).toHaveBeenCalledTimes(1);
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenCalledWith('404884', {
      force: false,
      signal: expect.any(AbortSignal),
    });

    await flushPromises();

    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.album.value?.id).toBe('404884');
    expect(ctx.state.highlightChapterId.value).toBeNull();
    expect(mocks.history.record).toHaveBeenCalledWith('404884', '测试漫画');
    expect(mocks.router.replace).toHaveBeenCalledWith({
      path: '/album/404884',
      query: {},
    });
    expect(document.title).toBe('JM404884 · JM Reader');
  });

  it('highlights a chapter response target and keeps the chapter query', async () => {
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum('400222', '系列'),
      highlightChapterId: '413446',
    });
    const ctx = mountAlbum('413446', '413447');
    await flushPromises();

    expect(ctx.state.highlightChapterId.value).toBe('413446');
    expect(mocks.router.replace).toHaveBeenCalledWith({
      path: '/album/400222',
      query: { chapter: '413446' },
    });
  });

  it('uses a valid chapter query when the resolver has no highlight and clears invalid ids', async () => {
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum(),
      highlightChapterId: null,
    });
    const withQuery = mountAlbum('404884', '413447');
    await flushPromises();
    expect(withQuery.state.highlightChapterId.value).toBe('413447');
    expect(mocks.router.replace).toHaveBeenLastCalledWith({
      path: '/album/404884',
      query: { chapter: '413447' },
    });

    mocks.router.replace.mockClear();
    mocks.jm.resolveAlbumByInput.mockClear();
    const invalidQuery = mountAlbum('404884', 'not-an-id');
    await flushPromises();
    expect(invalidQuery.state.highlightChapterId.value).toBeNull();
    expect(mocks.router.replace).toHaveBeenLastCalledWith({
      path: '/album/404884',
      query: {},
    });
  });

  it('does not replace an already canonical location', async () => {
    mocks.router.currentRoute.value = {
      path: '/album/404884',
      query: { chapter: '413446' },
    };
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum(),
      highlightChapterId: '413446',
    });
    mountAlbum('404884', '413446');
    await flushPromises();

    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it('updates highlighting without reloading or recording history for the same ready album', async () => {
    mocks.jm.resolveAlbumByInput.mockResolvedValue({
      album: makeAlbum(),
      highlightChapterId: null,
    });
    const ctx = mountAlbum();
    await flushPromises();
    mocks.router.replace.mockClear();
    mocks.jm.resolveAlbumByInput.mockClear();
    mocks.history.record.mockClear();

    mocks.router.currentRoute.value = {
      path: '/album/404884',
      query: { chapter: '413447' },
    };
    ctx.query.value = '413447';
    await nextTick();
    await flushPromises();

    expect(ctx.state.highlightChapterId.value).toBe('413447');
    expect(mocks.jm.resolveAlbumByInput).not.toHaveBeenCalled();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();

    mocks.router.currentRoute.value = { path: '/album/404884', query: {} };
    ctx.query.value = '413999';
    await nextTick();
    expect(ctx.state.highlightChapterId.value).toBeNull();
  });

  it.each([
    ['NOT_FOUND', 'not_found'],
    ['STRUCTURE_ERROR', 'structure_error'],
    ['UNAVAILABLE', 'unavailable'],
    ['CHAPTER_EMPTY', 'unavailable'],
  ] as const)('maps %s failures to %s without recording history', async (code, expected) => {
    const error = new JmApiError(code, '失败');
    mocks.jm.resolveAlbumByInput.mockRejectedValue(error);
    const ctx = mountAlbum();
    await flushPromises();

    expect(ctx.state.status.value).toBe(expected);
    expect(ctx.state.error.value).toBe(error);
    expect(ctx.state.album.value).toBeNull();
    expect(ctx.state.highlightChapterId.value).toBeNull();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(document.title).toBe('JM Reader');
  });

  it('retries with force and recovers from an error', async () => {
    mocks.jm.resolveAlbumByInput
      .mockRejectedValueOnce(new JmApiError('UNAVAILABLE', '失败'))
      .mockResolvedValueOnce({
        album: makeAlbum(),
        highlightChapterId: null,
      });
    const ctx = mountAlbum();
    await flushPromises();
    expect(ctx.state.status.value).toBe('unavailable');

    await ctx.state.reload();

    expect(mocks.jm.resolveAlbumByInput).toHaveBeenCalledTimes(2);
    expect(mocks.jm.resolveAlbumByInput).toHaveBeenLastCalledWith('404884', {
      force: true,
      signal: expect.any(AbortSignal),
    });
    expect(ctx.state.status.value).toBe('ready');
    expect(ctx.state.error.value).toBeNull();
    expect(mocks.history.record).toHaveBeenCalledTimes(1);
  });

  it('aborts an old request and discards stale responses after the album id changes', async () => {
    const first = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    const second = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    let call = 0;
    mocks.jm.resolveAlbumByInput.mockImplementation(() => {
      call += 1;
      return call === 1
        ? first.promise
        : second.promise;
    });
    const ctx = mountAlbum('404884');
    const firstSignal = mocks.jm.resolveAlbumByInput.mock.calls[0]?.[1]?.signal as AbortSignal;

    ctx.id.value = '400222';
    await nextTick();
    const secondSignal = mocks.jm.resolveAlbumByInput.mock.calls[1]?.[1]?.signal as AbortSignal;
    expect(firstSignal.aborted).toBe(true);
    expect(secondSignal.aborted).toBe(false);

    second.resolve({
      album: makeAlbum('400222', '新漫画'),
      highlightChapterId: null,
    });
    await flushPromises();
    first.resolve({
      album: makeAlbum('404884', '旧漫画'),
      highlightChapterId: null,
    });
    await flushPromises();

    expect(ctx.state.album.value?.id).toBe('400222');
    expect(ctx.state.status.value).toBe('ready');
    expect(mocks.history.record).toHaveBeenCalledTimes(1);
    expect(mocks.history.record).toHaveBeenCalledWith('400222', '新漫画');
    expect(mocks.router.replace).toHaveBeenCalledTimes(1);
    expect(mocks.router.replace).toHaveBeenCalledWith({
      path: '/album/400222',
      query: {},
    });
  });

  it('aborts on unmount, discards late responses and restores the title', async () => {
    const pending = deferred<{ album: AlbumDetail; highlightChapterId: null }>();
    mocks.jm.resolveAlbumByInput.mockReturnValue(pending.promise);
    const ctx = mountAlbum();
    const signal = mocks.jm.resolveAlbumByInput.mock.calls[0]?.[1]?.signal as AbortSignal;

    ctx.wrapper.unmount();
    expect(signal.aborted).toBe(true);

    pending.resolve({
      album: makeAlbum(),
      highlightChapterId: null,
    });
    await flushPromises();

    expect(ctx.state.status.value).toBe('loading');
    expect(ctx.state.album.value).toBeNull();
    expect(mocks.history.record).not.toHaveBeenCalled();
    expect(document.title).toBe('JM Reader');
  });
});
