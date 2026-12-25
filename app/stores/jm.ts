import type { ResolveAlbumResult } from '@/lib/jm/adapter';
import type { AlbumDetail, CachedChapter, JmConfig } from '@/types/jm';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { createJmAdapter } from '@/lib/jm/adapter';
import { buildImageHosts } from '@/lib/jm/urls';

interface CacheOptions {
  force?: boolean;
  signal?: AbortSignal;
}

function isGifFile(filename: string): boolean {
  return filename.toLowerCase().endsWith('.gif');
}

export const useJmStore = defineStore('jm', () => {
  const adapter = createJmAdapter();
  const config = ref<JmConfig | null>(null);
  const albums = ref<Record<string, AlbumDetail>>({});
  const chapters = ref<Record<string, CachedChapter>>({});
  const pendingAlbums = new Map<string, Promise<AlbumDetail>>();
  const pendingResolvedAlbums = new Map<string, Promise<ResolveAlbumResult>>();
  const pendingChapters = new Map<string, Promise<CachedChapter>>();

  function ensureConfig(force = false): Promise<JmConfig> {
    return adapter.getConfig(force).then((next) => {
      config.value = next;
      return next;
    });
  }

  function loadAlbum(id: string, options: CacheOptions = {}): Promise<AlbumDetail> {
    const { force = false, signal } = options;
    if (!force && albums.value[id]) {
      return Promise.resolve(albums.value[id]);
    }
    if (!force) {
      const pending = pendingAlbums.get(id);
      if (pending) {
        return pending;
      }
    }

    void ensureConfig();
    const request = adapter.fetchAlbum(id, signal)
      .then((album) => {
        if (!signal?.aborted && pendingAlbums.get(id) === request) {
          albums.value[id] = album;
        }
        return album;
      })
      .finally(() => {
        if (pendingAlbums.get(id) === request) {
          pendingAlbums.delete(id);
        }
      });
    pendingAlbums.set(id, request);
    return request;
  }

  function resolveAlbumByInput(
    requestedId: string,
    options: CacheOptions = {},
  ): Promise<ResolveAlbumResult> {
    const { force = false, signal } = options;
    if (!force) {
      const cachedAlbum = albums.value[requestedId] ?? findCachedAlbumByChapter(requestedId);
      if (cachedAlbum) {
        return Promise.resolve({
          album: cachedAlbum,
          highlightChapterId: cachedAlbum.id === requestedId
            ? null
            : requestedId,
        });
      }
      const pending = pendingResolvedAlbums.get(requestedId);
      if (pending) {
        return pending;
      }
    }

    void ensureConfig();
    const request = adapter.resolveAlbumByInput(requestedId, signal)
      .then((result) => {
        if (!signal?.aborted && pendingResolvedAlbums.get(requestedId) === request) {
          albums.value[result.album.id] = result.album;
        }
        return result;
      })
      .finally(() => {
        if (pendingResolvedAlbums.get(requestedId) === request) {
          pendingResolvedAlbums.delete(requestedId);
        }
      });
    pendingResolvedAlbums.set(requestedId, request);
    return request;
  }

  function findCachedAlbumByChapter(chapterId: string): AlbumDetail | null {
    for (const album of Object.values(albums.value)) {
      if (album.chapters.some(chapter => chapter.id === chapterId)) {
        return album;
      }
    }
    return null;
  }

  function loadChapter(photoId: string, options: CacheOptions = {}): Promise<CachedChapter> {
    const { force = false, signal } = options;
    if (!force && chapters.value[photoId]) {
      return Promise.resolve(chapters.value[photoId]);
    }
    if (!force) {
      const pending = pendingChapters.get(photoId);
      if (pending) {
        return pending;
      }
    }

    void ensureConfig();
    const request = adapter.fetchChapter(photoId, signal)
      .then(async (chapter) => {
        const allGif = chapter.images.every(isGifFile);
        const scramble = allGif
          ? { scrambleId: 0, fallback: false }
          : await adapter.getScrambleId(photoId, signal);
        const cached: CachedChapter = {
          ...chapter,
          scrambleId: scramble.scrambleId,
          scrambleFallback: scramble.fallback,
        };
        if (!signal?.aborted && pendingChapters.get(photoId) === request) {
          chapters.value[photoId] = cached;
        }
        return cached;
      })
      .finally(() => {
        if (pendingChapters.get(photoId) === request) {
          pendingChapters.delete(photoId);
        }
      });
    pendingChapters.set(photoId, request);
    return request;
  }

  function getImageHosts(): string[] {
    return buildImageHosts(config.value);
  }

  return {
    config,
    albums,
    chapters,
    ensureConfig,
    loadAlbum,
    resolveAlbumByInput,
    findCachedAlbumByChapter,
    loadChapter,
    getImageHosts,
  };
});
