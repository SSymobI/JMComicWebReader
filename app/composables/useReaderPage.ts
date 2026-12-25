import type { ComputedRef, Ref } from 'vue';
import type { AlbumDetail, ApiErrorCode, CachedChapter } from '@/types/jm';
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { isCanonicalId } from '#shared/jm/ids';
import { JmApiError } from '@/lib/jm/errors';
import { usePageTitle } from '@/lib/seo/title';
import { useHistoryStore } from '@/stores/history';
import { useJmStore } from '@/stores/jm';

export type ReaderStatus = 'loading' | 'ready' | 'not_found' | 'unavailable' | 'structure_error' | 'chapter_empty';
export type AlbumLoadStatus = 'idle' | 'loading' | 'ready' | 'not_found' | 'unavailable' | 'structure_error';

export interface ReaderPageState {
  status: Ref<ReaderStatus>;
  chapter: Ref<CachedChapter | null>;
  album: Ref<AlbumDetail | null>;
  sidebarAlbum: ComputedRef<AlbumDetail | null>;
  readerChapters: ComputedRef<AlbumDetail['chapters']>;
  albumStatus: Ref<AlbumLoadStatus>;
  sidebarErrorCode: ComputedRef<ApiErrorCode | null>;
  retryChapter: () => Promise<void>;
  retryAlbum: () => Promise<void>;
}

const API_ERROR_CODES: ApiErrorCode[] = [
  'INVALID_INPUT',
  'INVALID_ID',
  'NOT_FOUND',
  'UNAVAILABLE',
  'STRUCTURE_ERROR',
  'CHAPTER_EMPTY',
];

function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && API_ERROR_CODES.includes(value as ApiErrorCode);
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'name' in error
    && (error as { name?: unknown }).name === 'AbortError';
}

function normalizeError(error: unknown): JmApiError {
  if (error instanceof JmApiError) {
    return error;
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const candidate = error as { code?: unknown; message?: unknown };
    if (isApiErrorCode(candidate.code)) {
      return new JmApiError(
        candidate.code,
        typeof candidate.message === 'string'
          ? candidate.message
          : '接口暂不可用',
        error,
      );
    }
  }
  return new JmApiError('UNAVAILABLE', '接口暂不可用', error);
}

function mapChapterStatus(error: JmApiError): ReaderStatus {
  if (error.code === 'NOT_FOUND') {
    return 'not_found';
  }
  if (error.code === 'STRUCTURE_ERROR') {
    return 'structure_error';
  }
  if (error.code === 'CHAPTER_EMPTY') {
    return 'chapter_empty';
  }
  return 'unavailable';
}

function mapAlbumStatus(error: JmApiError): AlbumLoadStatus {
  if (error.code === 'NOT_FOUND') {
    return 'not_found';
  }
  if (error.code === 'STRUCTURE_ERROR') {
    return 'structure_error';
  }
  return 'unavailable';
}

function mapSidebarErrorCode(status: AlbumLoadStatus): ApiErrorCode | null {
  if (status === 'not_found') {
    return 'NOT_FOUND';
  }
  if (status === 'structure_error') {
    return 'STRUCTURE_ERROR';
  }
  if (status === 'unavailable') {
    return 'UNAVAILABLE';
  }
  return null;
}

export function useReaderPage(photoId: Ref<string>): ReaderPageState {
  const store = useJmStore();
  const history = useHistoryStore();
  const status = ref<ReaderStatus>('loading');
  const chapter = shallowRef<CachedChapter | null>(null);
  const album = shallowRef<AlbumDetail | null>(null);
  const albumStatus = ref<AlbumLoadStatus>('idle');

  const sidebarAlbum = computed<AlbumDetail | null>(() => {
    const currentAlbum = album.value;
    const currentChapter = chapter.value;
    if (!currentAlbum) {
      return null;
    }
    if (
      !currentChapter
      || currentAlbum.chapters.some(item => item.id === photoId.value)
    ) {
      return currentAlbum;
    }
    const chapters = [
      ...currentAlbum.chapters,
      {
        id: photoId.value,
        name: currentChapter.name,
        sort: currentAlbum.chapters.length + 1,
        index: currentAlbum.chapters.length,
      },
    ];
    return {
      ...currentAlbum,
      chapters,
      isSingleChapter: chapters.length <= 1,
    };
  });

  const readerChapters = computed(() => sidebarAlbum.value?.chapters ?? []);

  const sidebarErrorCode = computed<ApiErrorCode | null>(() => (
    sidebarAlbum.value
      ? null
      : mapSidebarErrorCode(albumStatus.value)
  ));

  let chapterController: AbortController | null = null;
  let albumController: AbortController | null = null;
  let requestToken = 0;
  let albumRequestToken = 0;

  usePageTitle(() => {
    if (status.value === 'loading') {
      return '正在加载章节… · JM Reader';
    }
    if (status.value === 'ready' && chapter.value) {
      return `${chapter.value.name} · JM Reader`;
    }
    return null;
  });

  function isCurrentRequest(token: number, signal: AbortSignal): boolean {
    return token === requestToken && !signal.aborted;
  }

  function isCurrentAlbumRequest(token: number, albumToken: number, signal: AbortSignal): boolean {
    return token === requestToken
      && albumToken === albumRequestToken
      && !signal.aborted;
  }

  function commitAlbum(nextAlbum: AlbumDetail, token: number, albumToken: number, signal: AbortSignal): void {
    if (!isCurrentAlbumRequest(token, albumToken, signal)) {
      return;
    }
    album.value = nextAlbum;
    albumStatus.value = 'ready';
    history.record(nextAlbum.id, nextAlbum.name);
  }

  function setAlbumFailure(error: JmApiError, token: number, albumToken: number, signal: AbortSignal): void {
    if (!isCurrentAlbumRequest(token, albumToken, signal)) {
      return;
    }
    album.value = null;
    albumStatus.value = mapAlbumStatus(error);
  }

  async function loadAlbumFor(
    id: string,
    force: boolean,
    token: number,
    albumToken: number,
    signal: AbortSignal,
    chapterTask: Promise<CachedChapter | null>,
  ): Promise<void> {
    let resolvedAlbum: AlbumDetail | null = null;
    let resolveError: JmApiError | null = null;

    try {
      const resolved = await store.resolveAlbumByInput(id, { force, signal });
      if (isCurrentAlbumRequest(token, albumToken, signal)) {
        resolvedAlbum = resolved.album;
      }
    }
    catch (caught) {
      if (!isCurrentAlbumRequest(token, albumToken, signal) || isAbortError(caught)) {
        return;
      }
      resolveError = normalizeError(caught);
    }

    const loadedChapter = await chapterTask;
    if (!isCurrentAlbumRequest(token, albumToken, signal)) {
      return;
    }

    if (loadedChapter && (!resolvedAlbum || resolvedAlbum.id !== loadedChapter.albumId)) {
      try {
        const finalAlbum = await store.loadAlbum(loadedChapter.albumId, { force, signal });
        commitAlbum(finalAlbum, token, albumToken, signal);
      }
      catch (caught) {
        if (!isCurrentAlbumRequest(token, albumToken, signal) || isAbortError(caught)) {
          return;
        }
        setAlbumFailure(normalizeError(caught), token, albumToken, signal);
      }
      return;
    }

    if (resolvedAlbum) {
      commitAlbum(resolvedAlbum, token, albumToken, signal);
      return;
    }

    setAlbumFailure(resolveError ?? new JmApiError('UNAVAILABLE', '接口暂不可用'), token, albumToken, signal);
  }

  async function load(force: boolean): Promise<void> {
    const token = ++requestToken;
    const albumToken = ++albumRequestToken;
    chapterController?.abort();
    albumController?.abort();
    const currentChapterController = new AbortController();
    const currentAlbumController = new AbortController();
    chapterController = currentChapterController;
    albumController = currentAlbumController;

    status.value = 'loading';
    chapter.value = null;

    const id = photoId.value;
    const cachedAlbum = !force && isCanonicalId(id)
      ? store.findCachedAlbumByChapter(id)
      : null;
    if (cachedAlbum) {
      album.value = cachedAlbum;
      albumStatus.value = 'ready';
    }
    else {
      album.value = null;
      albumStatus.value = 'loading';
    }

    if (!isCanonicalId(id)) {
      status.value = 'not_found';
      albumStatus.value = 'not_found';
      return;
    }

    const chapterTask = (async (): Promise<CachedChapter | null> => {
      try {
        const loaded = await store.loadChapter(id, {
          force,
          signal: currentChapterController.signal,
        });
        if (!isCurrentRequest(token, currentChapterController.signal)) {
          return null;
        }
        chapter.value = loaded;
        status.value = 'ready';
        return loaded;
      }
      catch (caught) {
        if (!isCurrentRequest(token, currentChapterController.signal) || isAbortError(caught)) {
          return null;
        }
        chapter.value = null;
        status.value = mapChapterStatus(normalizeError(caught));
        return null;
      }
    })();

    if (cachedAlbum) {
      await chapterTask;
      return;
    }

    const albumTask = loadAlbumFor(
      id,
      force,
      token,
      albumToken,
      currentAlbumController.signal,
      chapterTask,
    );

    await Promise.all([chapterTask, albumTask]);
  }

  async function retryAlbum(): Promise<void> {
    const id = photoId.value;
    const token = requestToken;
    const albumToken = ++albumRequestToken;
    albumController?.abort();
    const currentAlbumController = new AbortController();
    albumController = currentAlbumController;
    albumStatus.value = 'loading';

    if (!isCanonicalId(id)) {
      albumStatus.value = 'not_found';
      return;
    }

    await loadAlbumFor(
      id,
      true,
      token,
      albumToken,
      currentAlbumController.signal,
      Promise.resolve(chapter.value),
    );
  }

  watch(
    photoId,
    () => {
      void load(false);
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    chapterController?.abort();
    albumController?.abort();
    requestToken += 1;
    albumRequestToken += 1;
  });

  return {
    status,
    chapter,
    album,
    sidebarAlbum,
    readerChapters,
    albumStatus,
    sidebarErrorCode,
    retryChapter: () => load(true),
    retryAlbum,
  };
}
