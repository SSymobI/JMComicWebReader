// @vitest-environment node
import { createApp, createRouter, toWebHandler } from 'h3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_DOMAINS,
  APP_CONTENT_SECRET,
  APP_USER_AGENT,
  DEFAULT_APP_VERSION,
  DEFAULT_SCRAMBLE_ID,
  IMG_DOMAINS,
} from '#shared/jm/constants';
import { createToken } from '#shared/jm/crypto';
import coverHandler from '../../../server/api/cover/[id].get';
import scrambleHandler from '../../../server/api/scramble/[id].get';
import {
  createServerServices,
  extractScrambleId,
} from '../../../server/utils/jmServer';

const NOW = 1_700_000_000_000;
const TS = Math.floor(NOW / 1000);
const COVER_HOSTS = [
  'cdn-msp.jmapiproxy1.cc',
  IMG_DOMAINS[0]!,
  IMG_DOMAINS[1]!,
];

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html' },
  });
}

function coverResponse(body: Uint8Array | string, status = 200, contentType = 'image/webp'): Response {
  return new Response(status === 404
    ? null
    : (body as BodyInit), {
    status,
    headers: { 'content-type': contentType },
  });
}

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('extractScrambleId', () => {
  it('extracts positive integers from script assignments', () => {
    expect(extractScrambleId('var scramble_id = 220980;')).toBe(220980);
    expect(extractScrambleId('var   scramble_id=12345;')).toBe(12345);
    expect(extractScrambleId('<script>var scramble_id = 7;</script>')).toBe(7);
  });

  it('returns null for missing, zero, negative or unsafe values', () => {
    expect(extractScrambleId('')).toBeNull();
    expect(extractScrambleId('var scramble_id = 0;')).toBeNull();
    expect(extractScrambleId('var scramble_id = -5;')).toBeNull();
    expect(extractScrambleId('var scramble_id = 99999999999999999999;')).toBeNull();
    expect(extractScrambleId('var scramble_id = "123";')).toBeNull();
  });
});

describe('getScramble service', () => {
  it('rejects invalid ids without fetching', async () => {
    const fetchImpl = vi.fn();
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    for (const id of ['abc', '0', '01']) {
      await expect(services.getScramble(id)).resolves.toEqual({
        status: 400,
        body: {
          error: { code: 'INVALID_ID', message: '无效的章节 ID' },
        },
      });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('retries domains and sends the exact signed upstream request', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(htmlResponse('var scramble_id = 0;'))
      .mockResolvedValueOnce(htmlResponse('error', 500))
      .mockResolvedValueOnce(htmlResponse('var scramble_id = 220981;'));
    const services = createServerServices({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => NOW,
    });

    const result = await services.getScramble('413446');
    expect(result).toEqual({
      status: 200,
      body: { scrambleId: 220981, fallback: false },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    for (let index = 0; index < 3; index++) {
      const [url, init] = fetchImpl.mock.calls[index] as [string, RequestInit];
      expect(url).toBe(
        `https://${API_DOMAINS[index]}/chapter_view_template?id=413446&mode=vertical&page=0&app_img_shunt=1&express=off&v=${TS}`,
      );
      expect(init.headers).toEqual({
        'token': createToken(TS, APP_CONTENT_SECRET),
        'tokenparam': `${TS},${DEFAULT_APP_VERSION}`,
        'user-agent': APP_USER_AGENT,
      });
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('times out an attempt then succeeds on the next domain', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes(API_DOMAINS[0]!)) {
        return new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(abortError()));
        });
      }
      return Promise.resolve(htmlResponse('var scramble_id = 220982;'));
    });
    const services = createServerServices({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      timeoutMs: 1000,
    });
    const pending = services.getScramble('413446');
    await vi.advanceTimersByTimeAsync(1000);
    await expect(pending).resolves.toEqual({
      status: 200,
      body: { scrambleId: 220982, fallback: false },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('returns fallback after all domains fail', async () => {
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(htmlResponse('bad', 200))
      .mockResolvedValueOnce(htmlResponse('error', 500));
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(services.getScramble('413446')).resolves.toEqual({
      status: 200,
      body: { scrambleId: DEFAULT_SCRAMBLE_ID, fallback: true },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

describe('getCover service', () => {
  it('rejects invalid ids without fetching', async () => {
    const fetchImpl = vi.fn();
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    for (const id of ['abc', '0', '01']) {
      await expect(services.getCover(id)).resolves.toEqual({
        status: 400,
        body: {
          error: { code: 'INVALID_ID', message: '无效的漫画 ID' },
        },
      });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('skips a 404 host and returns image bytes with passthrough media type', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(coverResponse('missing', 404, 'image/webp'))
      .mockResolvedValueOnce(coverResponse(bytes, 200, 'image/webp; charset=binary'));
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });

    const result = await services.getCover('404884');
    expect(result).toEqual({
      status: 200,
      contentType: 'image/webp',
      body: bytes,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [firstUrl, firstInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    const [secondUrl] = fetchImpl.mock.calls[1] as [string];
    expect(firstUrl).toBe(`https://${COVER_HOSTS[0]}/media/albums/404884.jpg`);
    expect(secondUrl).toBe(`https://${COVER_HOSTS[1]}/media/albums/404884.jpg`);
    expect(firstInit.headers).toEqual({ 'user-agent': APP_USER_AGENT });
    expect(firstInit.signal).toBeInstanceOf(AbortSignal);
  });

  it('skips non-image content types and reports unavailable when mixed with failures', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(coverResponse('<html>', 200, 'text/html; charset=utf-8'))
      .mockResolvedValueOnce(coverResponse('', 404))
      .mockRejectedValueOnce(new Error('network'));
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(services.getCover('404884')).resolves.toEqual({
      status: 502,
      body: {
        error: { code: 'COVER_UNAVAILABLE', message: '封面暂不可用' },
      },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('returns 404 only when every attempt is 404', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(coverResponse('', 404));
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(services.getCover('404884')).resolves.toEqual({
      status: 404,
      body: {
        error: { code: 'COVER_NOT_FOUND', message: '未找到封面' },
      },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('returns 502 when all upstreams fail with server errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(coverResponse('error', 500, 'text/plain'));
    const services = createServerServices({ fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(services.getCover('404884')).resolves.toEqual({
      status: 502,
      body: {
        error: { code: 'COVER_UNAVAILABLE', message: '封面暂不可用' },
      },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

describe('nitro route handlers', () => {
  function createWebHandler() {
    const app = createApp();
    const router = createRouter();
    router.get('/api/scramble/:id', scrambleHandler);
    router.get('/api/cover/:id', coverHandler);
    app.use(router);
    return toWebHandler(app);
  }

  it('returns validation errors through handlers with JSON headers', async () => {
    const fetchImpl = vi.fn();
    vi.stubGlobal('fetch', fetchImpl);
    const handler = createWebHandler();

    const scramble = await handler(new Request('http://localhost/api/scramble/not-a-number'));
    expect(scramble.status).toBe(400);
    expect(scramble.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(scramble.headers.get('cache-control')).toBe('no-store');
    await expect(scramble.json()).resolves.toEqual({
      error: { code: 'INVALID_ID', message: '无效的章节 ID' },
    });

    const cover = await handler(new Request('http://localhost/api/cover/not-a-number'));
    expect(cover.status).toBe(400);
    expect(cover.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(cover.headers.get('cache-control')).toBe('no-store');
    expect(cover.headers.get('x-content-type-options')).toBe('nosniff');
    await expect(cover.json()).resolves.toEqual({
      error: { code: 'INVALID_ID', message: '无效的漫画 ID' },
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns scramble JSON and cover bytes with cache headers', async () => {
    const imageBytes = new Uint8Array([9, 8, 7]);
    const fetchImpl = vi.fn((url: string) => {
      if (url.includes('/chapter_view_template')) {
        return Promise.resolve(htmlResponse('var scramble_id = 220983;'));
      }
      return Promise.resolve(coverResponse(imageBytes, 200, 'image/jpeg'));
    });
    vi.stubGlobal('fetch', fetchImpl);
    const handler = createWebHandler();

    const scramble = await handler(new Request('http://localhost/api/scramble/413446'));
    expect(scramble.status).toBe(200);
    expect(scramble.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(scramble.headers.get('cache-control')).toBe('no-store');
    await expect(scramble.json()).resolves.toEqual({
      scrambleId: 220983,
      fallback: false,
    });

    const cover = await handler(new Request('http://localhost/api/cover/404884'));
    expect(cover.status).toBe(200);
    expect(cover.headers.get('content-type')).toBe('image/jpeg');
    expect(cover.headers.get('cache-control')).toBe(
      'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
    );
    expect(cover.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await cover.arrayBuffer())).toEqual(imageBytes);
  });

  it('returns cover error JSON through the handler', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(coverResponse('', 404));
    vi.stubGlobal('fetch', fetchImpl);
    const handler = createWebHandler();
    const cover = await handler(new Request('http://localhost/api/cover/404884'));
    expect(cover.status).toBe(404);
    expect(cover.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(cover.headers.get('cache-control')).toBe('no-store');
    expect(cover.headers.get('x-content-type-options')).toBe('nosniff');
    await expect(cover.json()).resolves.toEqual({
      error: { code: 'COVER_NOT_FOUND', message: '未找到封面' },
    });
  });
});
