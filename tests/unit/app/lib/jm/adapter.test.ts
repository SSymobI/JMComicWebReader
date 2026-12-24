import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_DOMAINS,
  APP_TOKEN_SECRET,
  DEFAULT_APP_VERSION,
  DEFAULT_SCRAMBLE_ID,
  IMG_DOMAINS,
} from '#shared/jm/constants';
import { createToken } from '#shared/jm/crypto';
import { createJmAdapter } from '@/lib/jm/adapter';

const NOW = 1_700_000_000_000;
const TS = Math.floor(NOW / 1000);
const SECRET_TOKEN = createToken(TS, APP_TOKEN_SECRET);

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn(async () => (typeof body === 'string'
      ? body
      : JSON.stringify(body))),
  } as unknown as Response;
}

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

function plainAlbum(id = '404884') {
  return {
    id,
    name: '测试漫画',
    author: '作者',
    series: [
      { id, name: '第一章', sort: 1 },
    ],
  };
}

function plainChapter(photoId = '413446', albumId = '400222') {
  return {
    id: photoId,
    series_id: albumId,
    name: '第一章',
    images: ['00001.webp', '00002.webp'],
  };
}

function envelope(data: unknown, code = 200) {
  return { code, data };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('createJmAdapter API requests', () => {
  it('fetches album with exact browser-safe headers and caches preferred domain', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse(envelope(plainAlbum()), 500))
      .mockResolvedValueOnce(jsonResponse(envelope(plainAlbum())));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });

    const album = await adapter.fetchAlbum('404884');
    expect(album.id).toBe('404884');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(firstUrl).toBe(`https://${API_DOMAINS[0]}/album?id=404884`);
    expect(firstInit).toMatchObject({
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    expect(firstInit.headers).toEqual({
      token: SECRET_TOKEN,
      tokenparam: `${TS},${DEFAULT_APP_VERSION}`,
      Accept: 'application/json',
    });
    expect(firstInit.signal).toBeInstanceOf(AbortSignal);
    const secondUrl = (fetchImpl.mock.calls[1] as [string])[0];
    expect(secondUrl).toContain(API_DOMAINS[1]!);

    fetchImpl.mockResolvedValueOnce(jsonResponse(envelope(plainAlbum())));
    await adapter.fetchAlbum('404884');
    expect((fetchImpl.mock.calls[2] as [string])[0]).toContain(API_DOMAINS[1]!);
  });

  it('exhausts three domains then reports unavailable', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse('broken', 500));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });
    await expect(adapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('does not retry not-found responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(envelope([])));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });
    await expect(adapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    fetchImpl.mockReset().mockResolvedValue(jsonResponse({}, 404));
    await expect(adapter.fetchChapter('413446')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    fetchImpl.mockReset().mockResolvedValue(jsonResponse({ code: 404, data: null }));
    await expect(adapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries structure and empty chapter errors across all domains', async () => {
    const structureFetch = vi.fn().mockResolvedValue(jsonResponse(envelope({ id: '404884' })));
    const structureAdapter = createJmAdapter({ fetchImpl: structureFetch as unknown as typeof fetch });
    await expect(structureAdapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'STRUCTURE_ERROR' });
    expect(structureFetch).toHaveBeenCalledTimes(3);

    const emptyFetch = vi.fn().mockResolvedValue(jsonResponse(envelope({ id: '413446', images: [] })));
    const emptyAdapter = createJmAdapter({ fetchImpl: emptyFetch as unknown as typeof fetch });
    await expect(emptyAdapter.fetchChapter('413446')).rejects.toMatchObject({ code: 'CHAPTER_EMPTY' });
    expect(emptyFetch).toHaveBeenCalledTimes(3);
  });

  it('maps non-json, decrypt and outer http failures to UNAVAILABLE after retries', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse('not json'))
      .mockResolvedValueOnce(jsonResponse({ code: 500, data: {} }))
      .mockResolvedValueOnce(jsonResponse({ code: 200, data: 'bad-cipher' }));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('maps network rejections to UNAVAILABLE after retries', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.fetchAlbum('404884')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('times out an attempt and continues to the next domain', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes(API_DOMAINS[0]!)) {
        return new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(abortError()));
        });
      }
      return Promise.resolve(jsonResponse(envelope(plainAlbum('400222'))));
    });
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
      timeoutMs: 1000,
    });
    const pending = adapter.fetchAlbum('400222');
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toMatchObject({ id: '400222' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('stops immediately when the external signal aborts', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn((_: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(abortError()));
    }));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const pending = adapter.fetchAlbum('404884', controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    fetchImpl.mockClear();
    await expect(adapter.fetchAlbum('404884', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects invalid ids without fetching', async () => {
    const fetchImpl = vi.fn();
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.fetchAlbum('bad')).rejects.toMatchObject({ code: 'INVALID_ID' });
    await expect(adapter.fetchChapter('0')).rejects.toMatchObject({ code: 'INVALID_ID' });
    await expect(adapter.resolveAlbumByInput('01')).rejects.toMatchObject({ code: 'INVALID_ID' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('adapter configuration', () => {
  it('loads setting, exposes normalized config and caches for ten minutes', async () => {
    let currentNow = NOW;
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(envelope({
      model_data: {
        img_host: 'https://custom.example.com/path/',
        jm3_version: '9.9.9',
      },
    })));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => currentNow,
    });
    const config = await adapter.getConfig();
    expect(config).toEqual({
      apiDomains: API_DOMAINS,
      imgHosts: ['custom.example.com', ...IMG_DOMAINS],
      appVersion: '9.9.9',
      fetchedAt: NOW,
      fallback: false,
    });
    expect(adapter.getCachedConfig()).toEqual(config);
    await adapter.getConfig();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect((fetchImpl.mock.calls[0] as [string])[0]).toBe(`https://${API_DOMAINS[0]}/setting`);

    currentNow += 10 * 60 * 1000;
    fetchImpl.mockResolvedValueOnce(jsonResponse(envelope({ img_host: 'second.example.com', jm3_version: 2 })));
    const refreshed = await adapter.getConfig();
    expect(refreshed.imgHosts[0]).toBe('second.example.com');
    expect(refreshed.appVersion).toBe('2');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('force reuses an in-flight request and shares single-flight', async () => {
    let resolveFetch!: (value: Response) => void;
    const fetchImpl = vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    }));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });
    const first = adapter.getConfig();
    const second = adapter.getConfig(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    resolveFetch(jsonResponse(envelope({ img_host: 'cdn.example.com' })));
    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
  });

  it('falls back, caches fallback and never blocks album while setting is pending', async () => {
    let resolveSetting!: (value: Response) => void;
    let settingCalls = 0;
    const fetchImpl = vi.fn((url: string) => {
      if (url.endsWith('/setting')) {
        if (settingCalls > 0) {
          return Promise.resolve(jsonResponse({ code: 500, data: null }));
        }
        settingCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveSetting = resolve;
        });
      }
      return Promise.resolve(jsonResponse(envelope(plainAlbum())));
    });
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });
    const configPromise = adapter.getConfig();
    const album = await adapter.fetchAlbum('404884');
    expect(album.id).toBe('404884');
    const albumCall = fetchImpl.mock.calls.find(call => String(call[0]).includes('/album?'));
    expect((albumCall?.[1] as RequestInit).headers).toMatchObject({
      tokenparam: `${TS},${DEFAULT_APP_VERSION}`,
    });
    resolveSetting(jsonResponse({ code: 500, data: null }));
    const fallback = await configPromise;
    expect(fallback).toMatchObject({
      apiDomains: API_DOMAINS,
      imgHosts: IMG_DOMAINS,
      appVersion: DEFAULT_APP_VERSION,
      fallback: true,
    });
    fetchImpl.mockClear();
    await adapter.getConfig();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('uses current cached version and configured domain after setting succeeds', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.endsWith('/setting')) {
        return Promise.resolve(jsonResponse(envelope({ img_host: 'x.example.com', jm3_version: '7.0' })));
      }
      return Promise.resolve(jsonResponse(envelope(plainAlbum())));
    });
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });
    await adapter.getConfig();
    await adapter.fetchAlbum('404884');
    const albumCall = fetchImpl.mock.calls.find(call => String(call[0]).includes('/album?'));
    expect((albumCall?.[1] as RequestInit).headers).toMatchObject({
      tokenparam: `${TS},7.0`,
    });
  });
});

describe('resolveAlbumByInput', () => {
  it('follows series_id from a chapter response and highlights the requested chapter', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('id=413446')) {
        return Promise.resolve(jsonResponse(envelope({
          ...plainChapter('413446', '400222'),
          name: null,
        })));
      }
      return Promise.resolve(jsonResponse(envelope({
        id: '400222',
        name: '系列',
        series: [
          { id: '413445', name: '一', sort: 1 },
          { id: '413446', name: '二', sort: 2 },
        ],
      })));
    });
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const result = await adapter.resolveAlbumByInput('413446');
    expect(result.album.id).toBe('400222');
    expect(result.highlightChapterId).toBe('413446');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('highlights requested chapter when album response directly lists it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(envelope({
      id: '400222',
      name: '系列',
      series: [
        { id: '413446', name: '二', sort: 2 },
      ],
    })));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const result = await adapter.resolveAlbumByInput('413446');
    expect(result.album.id).toBe('400222');
    expect(result.highlightChapterId).toBe('413446');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('clears highlight when target is absent and supports album requests', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(envelope({
      id: '400222',
      name: '系列',
      series: [
        { id: '999', name: '一', sort: 1 },
      ],
    })));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const missing = await adapter.resolveAlbumByInput('413446');
    expect(missing.highlightChapterId).toBeNull();

    fetchImpl.mockResolvedValueOnce(jsonResponse(envelope(plainAlbum('400222'))));
    const direct = await adapter.resolveAlbumByInput('400222');
    expect(direct.album.id).toBe('400222');
    expect(direct.highlightChapterId).toBeNull();
  });

  it('clears highlight after following series when chapter is not listed', async () => {
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('id=413446')) {
        return Promise.resolve(jsonResponse(envelope({
          id: '413446',
          series_id: '400222',
          name: null,
        })));
      }
      return Promise.resolve(jsonResponse(envelope({
        id: '400222',
        name: '系列',
        series: [
          { id: '999', name: '一', sort: 1 },
        ],
      })));
    });
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const result = await adapter.resolveAlbumByInput('413446');
    expect(result.album.id).toBe('400222');
    expect(result.highlightChapterId).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid series_id after retrying all domains', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(envelope({
      id: '413446',
      series_id: 'not-an-id',
      name: '章节',
    })));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.resolveAlbumByInput('413446')).rejects.toMatchObject({ code: 'STRUCTURE_ERROR' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

describe('getScrambleId', () => {
  it('returns a valid same-origin response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ scrambleId: 12345, fallback: false }));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.getScrambleId('413446')).resolves.toEqual({ scrambleId: 12345, fallback: false });
    expect(fetchImpl).toHaveBeenCalledWith('/api/scramble/413446', expect.objectContaining({
      credentials: 'omit',
    }));
  });

  it.each([
    [
      jsonResponse({}, 500),
    ],
    [
      jsonResponse('not json'),
    ],
    [
      jsonResponse({ scrambleId: 0, fallback: false }),
    ],
    [
      jsonResponse({ scrambleId: 123, fallback: 'no' }),
    ],
  ])('falls back for invalid response', async (response) => {
    const fetchImpl = vi.fn().mockResolvedValue(response);
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.getScrambleId('413446')).resolves.toEqual({
      scrambleId: DEFAULT_SCRAMBLE_ID,
      fallback: true,
    });
  });

  it('falls back when scramble request rejects', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network'));
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(adapter.getScrambleId('413446')).resolves.toEqual({
      scrambleId: DEFAULT_SCRAMBLE_ID,
      fallback: true,
    });
  });

  it('falls back on timeout but throws for external abort', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((_: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(abortError()));
    }));
    const adapter = createJmAdapter({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      timeoutMs: 500,
    });
    const timeout = adapter.getScrambleId('413446');
    await vi.advanceTimersByTimeAsync(500);
    await expect(timeout).resolves.toEqual({ scrambleId: DEFAULT_SCRAMBLE_ID, fallback: true });

    const controller = new AbortController();
    const aborted = adapter.getScrambleId('413446', controller.signal);
    controller.abort();
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('throws immediately when signal is already aborted', async () => {
    const fetchImpl = vi.fn();
    const adapter = createJmAdapter({ fetchImpl: fetchImpl as unknown as typeof fetch });
    const controller = new AbortController();
    controller.abort();
    await expect(adapter.getScrambleId('413446', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
