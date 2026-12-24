import type { Ref } from 'vue';
import type { LocationQuery } from 'vue-router';
import type { AlbumDetail, ApiErrorCode } from '@/types/jm';
import { onScopeDispose, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { isCanonicalId } from '#shared/jm/ids';
import { JmApiError } from '@/lib/jm/errors';
import { usePageTitle } from '@/lib/seo/title';
import { useHistoryStore } from '@/stores/history';
import { useJmStore } from '@/stores/jm';

export type AlbumPageStatus = 'loading' | 'ready' | 'not_found' | 'unavailable' | 'structure_error';

export interface AlbumPageState {
  status: Ref<AlbumPageStatus>;
  album: Ref<AlbumDetail | null>;
  error: Ref<JmApiError | null>;
  highlightChapterId: Ref<string | null>;
  reload: () => Promise<void>;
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

function mapPageStatus(error: JmApiError): AlbumPageStatus {
  if (error.code === 'NOT_FOUND') {
    return 'not_found';
  }
  if (error.code === 'STRUCTURE_ERROR') {
    return 'structure_error';
  }
  return 'unavailable';
}

function findChapter(album: AlbumDetail | null, chapterId: string | null | undefined): string | null {
  if (!album || !chapterId || !isCanonicalId(chapterId)) {
    return null;
  }
  return album.chapters.some(chapter => chapter.id === chapterId)
    ? chapterId
    : null;
}

function isEquivalentLocation(
  current: { path: string; query: LocationQuery },
  path: string,
  query: Record<string, string>,
): boolean {
  if (current.path !== path) {
    return false;
  }
  const expectedKeys = Object.keys(query);
  const currentKeys = Object.keys(current.query).filter(key => current.query[key] !== undefined);
  if (expectedKeys.length !== currentKeys.length) {
    return false;
  }
  return expectedKeys.every((key) => {
    const actual = current.query[key];
    const expected = query[key];
    if (Array.isArray(actual)) {
      return actual.length === 1 && actual[0] === expected;
    }
    return actual === expected;
  });
}

export function useAlbumPage(
  albumId: Ref<string>,
  chapterQuery: Ref<string | undefined>,
): AlbumPageState {
  const router = useRouter();
  const store = useJmStore();
  const history = useHistoryStore();
  const status = ref<AlbumPageStatus>('loading');
  const album = ref<AlbumDetail | null>(null);
  const error = ref<JmApiError | null>(null);
  const highlightChapterId = ref<string | null>(null);

  let controller: AbortController | null = null;
  let requestToken = 0;

  usePageTitle(() => (
    status.value === 'ready' && album.value
      ? `JM${album.value.id} · JM Reader`
      : null
  ));

  function updateHighlight(nextAlbum: AlbumDetail | null, candidate?: string | null): void {
    highlightChapterId.value = findChapter(nextAlbum, candidate)
      ?? findChapter(nextAlbum, chapterQuery.value);
  }

  async function load(force: boolean): Promise<void> {
    const token = ++requestToken;
    controller?.abort();
    const currentController = new AbortController();
    controller = currentController;
    album.value = null;
    highlightChapterId.value = null;
    error.value = null;

    if (!isCanonicalId(albumId.value)) {
      status.value = 'not_found';
      return;
    }

    status.value = 'loading';
    try {
      void Promise.resolve(store.ensureConfig()).catch(() => {});
    }
    catch {
      // Configuration loading is non-blocking and falls back to built-in defaults.
    }

    try {
      const result = await store.resolveAlbumByInput(albumId.value, {
        force,
        signal: currentController.signal,
      });
      if (token !== requestToken) {
        return;
      }

      album.value = result.album;
      highlightChapterId.value = findChapter(result.album, result.highlightChapterId)
        ?? findChapter(result.album, chapterQuery.value);
      status.value = 'ready';
      history.record(result.album.id, result.album.name);

      const path = `/album/${result.album.id}`;
      const query: Record<string, string> = highlightChapterId.value
        ? { chapter: highlightChapterId.value }
        : {};
      if (!isEquivalentLocation(router.currentRoute.value, path, query)) {
        await Promise.resolve(router.replace({ path, query })).catch(() => {});
      }
    }
    catch (caught) {
      if (token !== requestToken || currentController.signal.aborted || isAbortError(caught)) {
        return;
      }
      const normalized = normalizeError(caught);
      error.value = normalized;
      highlightChapterId.value = null;
      status.value = mapPageStatus(normalized);
    }
  }

  watch(
    [albumId, chapterQuery],
    ([id, chapter]) => {
      if (status.value === 'ready' && album.value?.id === id) {
        updateHighlight(album.value, chapter);
        return;
      }
      void load(false);
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    controller?.abort();
    requestToken += 1;
  });

  return {
    status,
    album,
    error,
    highlightChapterId,
    reload: () => load(true),
  };
}
