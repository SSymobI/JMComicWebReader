import type { ImagePageLoaderDeps } from '@/lib/image/loadImagePage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ImageLoadError,
  loadImagePage,
  pickCandidateHosts,
} from '@/lib/image/loadImagePage';

function imageResponse(
  body = 'image-bytes',
  options: { status?: number; contentType?: string | null } = {},
): Response {
  const status = options.status ?? 200;
  const contentType = options.contentType === undefined
    ? 'image/webp'
    : options.contentType;
  const headers = new Headers();
  if (contentType) {
    headers.set('content-type', contentType);
  }
  const blob = new Blob([body], { type: contentType ?? '' });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    blob: vi.fn(async () => blob),
  } as unknown as Response;
}

function createDeps() {
  const drawImage = vi.fn();
  const closeBitmap = vi.fn();
  const bitmapSource = { kind: 'bitmap' } as unknown as CanvasImageSource;
  const imageSource = { kind: 'image' } as unknown as CanvasImageSource;
  const fetchImpl = vi.fn();
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
  const revokeObjectURL = vi.fn();
  const decodeBitmap = vi.fn(async () => ({
    source: bitmapSource,
    width: 600,
    height: 900,
    close: closeBitmap,
  }));
  const loadImageElement = vi.fn(async () => ({
    source: imageSource,
    width: 600,
    height: 900,
  }));
  const createCanvas = vi.fn((width: number, height: number) => ({
    width,
    height,
  }) as unknown as HTMLCanvasElement);
  const getContext = vi.fn(() => ({ drawImage }) as Pick<CanvasRenderingContext2D, 'drawImage'>);
  const deps: ImagePageLoaderDeps = {
    fetchImpl: fetchImpl as unknown as typeof fetch,
    timeoutMs: 1_000,
    createObjectURL,
    revokeObjectURL,
    decodeBitmap,
    loadImageElement,
    createCanvas,
    getContext,
  };
  return {
    deps,
    fetchImpl,
    createObjectURL,
    revokeObjectURL,
    decodeBitmap,
    loadImageElement,
    createCanvas,
    getContext,
    drawImage,
    closeBitmap,
    bitmapSource,
    imageSource,
  };
}

const baseInput = {
  photoId: '404884',
  filename: '00001.webp',
  scrambleId: 220980,
  hosts: ['img1.example.com', 'img2.example.com', 'img3.example.com'],
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pickCandidateHosts', () => {
  it('deduplicates hosts, wraps the start index and limits candidates', () => {
    expect(pickCandidateHosts(['a', 'a', 'b', 'c', 'd'], 1)).toEqual(['b', 'c', 'd']);
    expect(pickCandidateHosts(['a', 'b', 'c', 'd'], 3)).toEqual(['d', 'a', 'b']);
    expect(pickCandidateHosts(['a', 'b', 'c', 'd'], 2, 2)).toEqual(['c', 'd']);
    expect(pickCandidateHosts(['a', 'b'], 7)).toEqual(['b', 'a']);
    expect(pickCandidateHosts(['a', 'b', 'c'], -1)).toEqual(['c', 'a', 'b']);
  });

  it('returns no candidates for an empty host list', () => {
    expect(pickCandidateHosts([], 0)).toEqual([]);
  });
});

describe('loadImagePage', () => {
  it('fetches with CORS options and no custom headers', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse());

    await loadImagePage({
      ...baseInput,
      scrambleId: 500000,
    }, ctx.deps);

    expect(ctx.fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = ctx.fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://img1.example.com/media/photos/404884/00001.webp');
    expect(init).toMatchObject({
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toBeUndefined();
  });

  it.each([
    ['00001.webp', 500000],
    ['00001.GIF', 220980],
  ])('returns an object URL for %s without decoding', async (filename, scrambleId) => {
    const ctx = createDeps();
    ctx.createObjectURL.mockReturnValue('blob:gif-url');
    ctx.fetchImpl.mockResolvedValue(imageResponse());

    const result = await loadImagePage({
      ...baseInput,
      filename,
      scrambleId,
    }, ctx.deps);

    expect(result.kind).toBe('image');
    expect(result.num).toBe(0);
    expect(result.src).toBe('blob:gif-url');
    expect(ctx.createObjectURL).toHaveBeenCalledTimes(1);
    expect(ctx.decodeBitmap).not.toHaveBeenCalled();
    expect(ctx.loadImageElement).not.toHaveBeenCalled();
    expect(ctx.createCanvas).not.toHaveBeenCalled();

    result.dispose();
    result.dispose();
    expect(ctx.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(ctx.revokeObjectURL).toHaveBeenCalledWith('blob:gif-url');
  });

  it('tries at most three hosts and skips errors and non-image responses', async () => {
    const ctx = createDeps();
    ctx.fetchImpl
      .mockResolvedValueOnce(imageResponse('server-error', { status: 503 }))
      .mockResolvedValueOnce(imageResponse('<html>', { contentType: 'text/html' }))
      .mockResolvedValueOnce(imageResponse());

    const result = await loadImagePage({
      ...baseInput,
      scrambleId: 500000,
      hosts: [
        'a.example.com',
        'b.example.com',
        'c.example.com',
        'd.example.com',
      ],
    }, ctx.deps);

    expect(ctx.fetchImpl).toHaveBeenCalledTimes(3);
    expect(ctx.fetchImpl.mock.calls.map(call => call[0])).toEqual([
      'https://a.example.com/media/photos/404884/00001.webp',
      'https://b.example.com/media/photos/404884/00001.webp',
      'https://c.example.com/media/photos/404884/00001.webp',
    ]);
    expect(result.kind).toBe('image');
  });

  it('starts retry candidates at hostStart and wraps around', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse('bad', { status: 404 }));

    await expect(loadImagePage({
      ...baseInput,
      scrambleId: 500000,
      hosts: [
        'a.example.com',
        'b.example.com',
        'c.example.com',
        'd.example.com',
      ],
      hostStart: 3,
    }, ctx.deps)).rejects.toBeInstanceOf(ImageLoadError);

    expect(ctx.fetchImpl.mock.calls.map(call => call[0])).toEqual([
      'https://d.example.com/media/photos/404884/00001.webp',
      'https://a.example.com/media/photos/404884/00001.webp',
      'https://b.example.com/media/photos/404884/00001.webp',
    ]);
  });

  it('throws ImageLoadError after all candidates fail', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockRejectedValue(new Error('network'));

    const promise = loadImagePage(baseInput, ctx.deps);

    await expect(promise).rejects.toMatchObject({
      name: 'ImageLoadError',
      code: 'PAGE_LOAD_FAILED',
      message: '图片加载失败',
    });
    await expect(promise).rejects.toBeInstanceOf(ImageLoadError);
  });

  it('rejects immediately when the external signal is already aborted', async () => {
    const ctx = createDeps();
    const controller = new AbortController();
    controller.abort();

    await expect(loadImagePage({
      ...baseInput,
      signal: controller.signal,
    }, ctx.deps)).rejects.toMatchObject({ name: 'AbortError' });
    expect(ctx.fetchImpl).not.toHaveBeenCalled();
  });

  it('aborts an in-flight request without trying the next host', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockImplementation(() => new Promise<Response>(() => {}));
    const controller = new AbortController();
    const pending = loadImagePage({
      ...baseInput,
      signal: controller.signal,
    }, ctx.deps);
    await vi.waitFor(() => expect(ctx.fetchImpl).toHaveBeenCalledTimes(1));
    const expectation = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await expectation;

    expect(ctx.fetchImpl).toHaveBeenCalledTimes(1);
    const init = ctx.fetchImpl.mock.calls[0]?.[1] as RequestInit;
    expect(init.signal?.aborted).toBe(true);
  });

  it('times out one host and continues to the next host', async () => {
    vi.useFakeTimers();
    const ctx = createDeps();
    ctx.fetchImpl
      .mockImplementationOnce(() => new Promise<Response>(() => {}))
      .mockResolvedValueOnce(imageResponse());

    const pending = loadImagePage({
      ...baseInput,
      scrambleId: 500000,
      hosts: ['slow.example.com', 'fast.example.com'],
    }, {
      ...ctx.deps,
      timeoutMs: 50,
    });
    await vi.advanceTimersByTimeAsync(50);
    const result = await pending;

    expect(result.kind).toBe('image');
    expect(ctx.fetchImpl).toHaveBeenCalledTimes(2);
    expect(ctx.fetchImpl.mock.calls[1]?.[0]).toBe(
      'https://fast.example.com/media/photos/404884/00001.webp',
    );
  });

  it('decodes and draws a scrambled image, closes the bitmap, and returns a canvas', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse());

    const result = await loadImagePage(baseInput, ctx.deps);

    expect(result.kind).toBe('canvas');
    expect(result.num).toBe(16);
    expect(result.canvas).toEqual({ width: 600, height: 900 });
    expect(ctx.decodeBitmap).toHaveBeenCalledTimes(1);
    expect(ctx.loadImageElement).not.toHaveBeenCalled();
    expect(ctx.createObjectURL).not.toHaveBeenCalled();
    expect(ctx.createCanvas).toHaveBeenCalledWith(600, 900);
    expect(ctx.getContext).toHaveBeenCalledWith(result.canvas);
    expect(ctx.drawImage).toHaveBeenCalledTimes(16);
    expect(ctx.drawImage).toHaveBeenNthCalledWith(
      1,
      ctx.bitmapSource,
      0,
      840,
      600,
      60,
      0,
      0,
      600,
      60,
    );
    expect(ctx.drawImage).toHaveBeenNthCalledWith(
      16,
      ctx.bitmapSource,
      0,
      0,
      600,
      56,
      0,
      844,
      600,
      56,
    );
    expect(ctx.closeBitmap).toHaveBeenCalledTimes(1);
    result.dispose();
  });

  it('falls back to an image element when bitmap decoding fails and revokes the URL', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse());
    ctx.decodeBitmap.mockRejectedValueOnce(new Error('decode failed'));
    ctx.createObjectURL.mockReturnValue('blob:fallback');

    const result = await loadImagePage(baseInput, ctx.deps);

    expect(result.kind).toBe('canvas');
    expect(ctx.decodeBitmap).toHaveBeenCalledTimes(1);
    expect(ctx.createObjectURL).toHaveBeenCalledTimes(1);
    expect(ctx.loadImageElement).toHaveBeenCalledWith('blob:fallback');
    expect(ctx.drawImage).toHaveBeenCalledTimes(16);
    expect(ctx.drawImage).toHaveBeenNthCalledWith(
      1,
      ctx.imageSource,
      0,
      840,
      600,
      60,
      0,
      0,
      600,
      60,
    );
    expect(ctx.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(ctx.revokeObjectURL).toHaveBeenCalledWith('blob:fallback');
    expect(ctx.closeBitmap).not.toHaveBeenCalled();
  });

  it('revokes a fallback URL and continues after an element load failure', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse());
    ctx.decodeBitmap
      .mockRejectedValueOnce(new Error('decode failed'))
      .mockResolvedValueOnce({
        source: ctx.bitmapSource,
        width: 600,
        height: 900,
        close: ctx.closeBitmap,
      });
    ctx.loadImageElement.mockRejectedValueOnce(new Error('image failed'));
    ctx.createObjectURL.mockReturnValueOnce('blob:failed');
    ctx.fetchImpl.mockResolvedValue(imageResponse());

    const result = await loadImagePage({
      ...baseInput,
      hosts: ['a.example.com', 'b.example.com'],
    }, ctx.deps);

    expect(result.kind).toBe('canvas');
    expect(ctx.revokeObjectURL).toHaveBeenCalledWith('blob:failed');
    expect(ctx.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('continues to the next host when createCanvas throws and when context is null', async () => {
    const ctx = createDeps();
    ctx.fetchImpl.mockResolvedValue(imageResponse());
    ctx.createCanvas.mockImplementationOnce(() => {
      throw new Error('canvas failed');
    });
    ctx.getContext.mockReturnValueOnce(null);

    await expect(loadImagePage({
      ...baseInput,
      hosts: ['a.example.com', 'b.example.com'],
    }, ctx.deps)).rejects.toBeInstanceOf(ImageLoadError);

    expect(ctx.fetchImpl).toHaveBeenCalledTimes(2);
    expect(ctx.closeBitmap).toHaveBeenCalledTimes(2);
  });
});
