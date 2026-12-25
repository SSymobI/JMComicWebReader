import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_DOMAINS,
  DEFAULT_SCRAMBLE_ID,
  IMG_DOMAINS,
} from '#shared/jm/constants';
import { useJmStore } from '@/stores/jm';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn(async () => (typeof body === 'string'
      ? body
      : JSON.stringify(body))),
  } as unknown as Response;
}

function envelope(data: unknown, code = 200) {
  return { code, data };
}

function rawAlbum(id = '404884') {
  return {
    id,
    name: '测试漫画',
    author: '作者',
    series: [
      { id, name: '第一话', sort: 1 },
    ],
  };
}

function rawChapter(images: string[], photoId = '413446', albumId = '400222') {
  return {
    id: photoId,
    series_id: albumId,
    name: '第一话',
    images,
  };
}

function setup(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    return handler(String(input), init);
  });
  vi.stubGlobal('fetch', fetchMock);
  setActivePinia(createPinia());
  const store = useJmStore();
  return { fetchMock, store };
}

function countCalls(fetchMock: ReturnType<typeof vi.fn>, fragment: string) {
  return fetchMock.mock.calls.filter(call => String(call[0]).includes(fragment)).length;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('useJmStore album cache', () => {
  it('caches albums, shares concurrent requests and bypasses cache on force', async () => {
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      return jsonResponse(envelope(rawAlbum()));
    });

    const [first, second] = await Promise.all([
      store.loadAlbum('404884'),
      store.loadAlbum('404884'),
    ]);
    expect(first.id).toBe('404884');
    expect(second).toEqual(first);
    expect(countCalls(fetchMock, '/album?id=404884')).toBe(1);

    await store.loadAlbum('404884');
    expect(countCalls(fetchMock, '/album?id=404884')).toBe(1);
    expect(store.albums['404884']?.name).toBe('测试漫画');

    await store.loadAlbum('404884', { force: true });
    expect(countCalls(fetchMock, '/album?id=404884')).toBe(2);
  });

  it('does not cache failures and retries with one request each time', async () => {
    let albumCalls = 0;
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      albumCalls += 1;
      if (albumCalls === 1) {
        return jsonResponse({ code: 404, data: null });
      }
      return jsonResponse(envelope(rawAlbum()));
    });

    await expect(store.loadAlbum('404884')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(store.albums['404884']).toBeUndefined();
    expect(countCalls(fetchMock, '/album?id=404884')).toBe(1);

    const album = await store.loadAlbum('404884');
    expect(album.id).toBe('404884');
    expect(countCalls(fetchMock, '/album?id=404884')).toBe(2);
  });

  it('writes resolved albums into cache keyed by final album id', async () => {
    const { store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/album?id=413446')) {
        return jsonResponse(envelope({
          id: '413446',
          series_id: '400222',
          name: null,
          images: ['00001.webp'],
        }));
      }
      return jsonResponse(envelope({
        id: '400222',
        name: '系列',
        series: [
          { id: '413445', name: '一', sort: 1 },
          { id: '413446', name: '二', sort: 2 },
        ],
      }));
    });

    const result = await store.resolveAlbumByInput('413446');
    expect(result.album.id).toBe('400222');
    expect(result.highlightChapterId).toBe('413446');
    expect(store.albums['400222']?.name).toBe('系列');
    expect(store.albums['413446']).toBeUndefined();
  });

  it('reuses a cached album by chapter id and keeps concurrent resolution deduplicated', async () => {
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/album?id=413446')) {
        return jsonResponse(envelope({
          id: '413446',
          series_id: '400222',
          name: null,
          images: ['00001.webp'],
        }));
      }
      return jsonResponse(envelope({
        id: '400222',
        name: '系列',
        series: [
          { id: '413445', name: '一', sort: 1 },
          { id: '413446', name: '二', sort: 2 },
        ],
      }));
    });

    const first = await store.resolveAlbumByInput('413446');
    expect(store.findCachedAlbumByChapter('413445')?.id).toBe('400222');
    expect(store.findCachedAlbumByChapter('missing')).toBeNull();
    const callsAfterResolve = fetchMock.mock.calls.length;

    const second = await store.resolveAlbumByInput('413445');
    expect(second).toEqual({
      album: first.album,
      highlightChapterId: '413445',
    });
    const album = await store.resolveAlbumByInput('400222');
    expect(album.highlightChapterId).toBeNull();
    expect(fetchMock.mock.calls.length).toBe(callsAfterResolve);
  });
});

describe('useJmStore chapter cache', () => {
  it('loads chapter and scramble once for concurrent calls and caches the result', async () => {
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/chapter?')) {
        return jsonResponse(envelope(rawChapter(['00001.webp', '00002.jpg'])));
      }
      if (url.startsWith('/api/scramble/')) {
        return jsonResponse({ scrambleId: 12345, fallback: false });
      }
      throw new Error(`unexpected ${url}`);
    });

    const [first, second] = await Promise.all([
      store.loadChapter('413446'),
      store.loadChapter('413446'),
    ]);
    expect(first.photoId).toBe('413446');
    expect(first.scrambleId).toBe(12345);
    expect(first.scrambleFallback).toBe(false);
    expect(second).toEqual(first);
    expect(countCalls(fetchMock, '/chapter?id=413446')).toBe(1);
    expect(countCalls(fetchMock, '/api/scramble/413446')).toBe(1);

    await store.loadChapter('413446');
    expect(countCalls(fetchMock, '/chapter?id=413446')).toBe(1);
    expect(store.chapters['413446']?.scrambleId).toBe(12345);

    await store.loadChapter('413446', { force: true });
    expect(countCalls(fetchMock, '/chapter?id=413446')).toBe(2);
    expect(countCalls(fetchMock, '/api/scramble/413446')).toBe(2);
  });

  it('skips scramble request when every image is gif', async () => {
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/chapter?')) {
        return jsonResponse(envelope(rawChapter(['00001.gif', '00002.GIF'])));
      }
      throw new Error(`unexpected ${url}`);
    });

    const chapter = await store.loadChapter('413446');
    expect(chapter.scrambleId).toBe(0);
    expect(chapter.scrambleFallback).toBe(false);
    expect(countCalls(fetchMock, '/api/scramble/')).toBe(0);
  });

  it('requests scramble for mixed gif and non-gif images', async () => {
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/chapter?')) {
        return jsonResponse(envelope(rawChapter(['00001.gif', '00002.webp'])));
      }
      if (url.startsWith('/api/scramble/')) {
        return jsonResponse({ scrambleId: 54321, fallback: true });
      }
      throw new Error(`unexpected ${url}`);
    });

    const chapter = await store.loadChapter('413446');
    expect(chapter.scrambleId).toBe(54321);
    expect(chapter.scrambleFallback).toBe(true);
    expect(countCalls(fetchMock, '/api/scramble/')).toBe(1);
  });

  it('does not cache an aborted request and allows a clean retry', async () => {
    let shouldAbort = true;
    const { fetchMock, store } = setup((url, init) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/chapter?')) {
        if (shouldAbort) {
          return new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        }
        return jsonResponse(envelope(rawChapter(['00001.webp'])));
      }
      if (url.startsWith('/api/scramble/')) {
        return jsonResponse({ scrambleId: 12345, fallback: false });
      }
      throw new Error(`unexpected ${url}`);
    });

    const controller = new AbortController();
    const pending = store.loadChapter('413446', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(store.chapters['413446']).toBeUndefined();

    shouldAbort = false;
    const chapter = await store.loadChapter('413446');
    expect(chapter.photoId).toBe('413446');
    expect(countCalls(fetchMock, '/chapter?id=413446')).toBe(2);
  });

  it('keeps fallback scramble result when scramble endpoint is unavailable', async () => {
    const { store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: 'cdn.example.com' }));
      }
      if (url.includes('/chapter?')) {
        return jsonResponse(envelope(rawChapter(['00001.webp'])));
      }
      if (url.startsWith('/api/scramble/')) {
        return jsonResponse({ error: 'bad' }, 500);
      }
      throw new Error(`unexpected ${url}`);
    });

    const chapter = await store.loadChapter('413446');
    expect(chapter.scrambleId).toBe(DEFAULT_SCRAMBLE_ID);
    expect(chapter.scrambleFallback).toBe(true);
  });
});

describe('useJmStore configuration', () => {
  it('prefers configured image host and refreshes on force', async () => {
    let currentHost = 'custom.example.com';
    const { fetchMock, store } = setup((url) => {
      if (url.endsWith('/setting')) {
        return jsonResponse(envelope({ img_host: currentHost, jm3_version: '3.0' }));
      }
      throw new Error(`unexpected ${url}`);
    });

    expect(store.config).toBeNull();
    expect(store.getImageHosts()).toEqual(IMG_DOMAINS);

    const config = await store.ensureConfig();
    expect(config.apiDomains).toEqual(API_DOMAINS);
    expect(store.config?.appVersion).toBe('3.0');
    const hosts = store.getImageHosts();
    expect(hosts[0]).toBe('custom.example.com');
    expect(new Set(hosts).size).toBe(hosts.length);
    expect(countCalls(fetchMock, '/setting')).toBe(1);

    await store.ensureConfig();
    expect(countCalls(fetchMock, '/setting')).toBe(1);

    currentHost = 'next.example.com';
    await store.ensureConfig(true);
    expect(countCalls(fetchMock, '/setting')).toBe(2);
    expect(store.getImageHosts()[0]).toBe('next.example.com');
  });

  it('does not block album or chapter loading while setting is pending', async () => {
    let resolveSetting!: (value: Response) => void;
    let settingCalls = 0;
    const { store } = setup((url) => {
      if (url.endsWith('/setting')) {
        if (settingCalls > 0) {
          return jsonResponse({ code: 500, data: null });
        }
        settingCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveSetting = resolve;
        });
      }
      if (url.includes('/album?')) {
        return jsonResponse(envelope(rawAlbum()));
      }
      if (url.includes('/chapter?')) {
        return jsonResponse(envelope(rawChapter(['00001.gif'])));
      }
      throw new Error(`unexpected ${url}`);
    });

    const configPromise = store.ensureConfig();
    const album = await store.loadAlbum('404884');
    expect(album.id).toBe('404884');
    const chapter = await store.loadChapter('413446');
    expect(chapter.scrambleId).toBe(0);

    resolveSetting(jsonResponse({ code: 500, data: null }));
    const config = await configPromise;
    expect(config.fallback).toBe(true);
    expect(store.config?.fallback).toBe(true);
    expect(store.getImageHosts()).toEqual(IMG_DOMAINS);
  });
});
