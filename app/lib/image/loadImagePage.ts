import { buildPhotoUrl } from '@/lib/jm/urls';
import { drawScrambled } from './renderScramble';
import { getNum } from './scramble';

export type ImageCanvas = HTMLCanvasElement;

export interface LoadedImagePage {
  kind: 'image' | 'canvas';
  num: number;
  src?: string;
  canvas?: ImageCanvas;
  dispose: () => void;
}

export interface ImagePageLoadInput {
  photoId: string;
  filename: string;
  scrambleId: number;
  hosts: string[];
  hostStart?: number;
  signal?: AbortSignal;
}

export interface ImagePageLoaderDeps {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  decodeBitmap?: (blob: Blob) => Promise<{
    source: CanvasImageSource;
    width: number;
    height: number;
    close?: () => void;
  }>;
  loadImageElement?: (url: string) => Promise<{
    source: CanvasImageSource;
    width: number;
    height: number;
  }>;
  createCanvas?: (width: number, height: number) => ImageCanvas;
  getContext?: (canvas: ImageCanvas) => Pick<CanvasRenderingContext2D, 'drawImage'> | null;
}

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
}

export class ImageLoadError extends Error {
  readonly code = 'PAGE_LOAD_FAILED' as const;

  constructor(message = '图片加载失败') {
    super(message);
    this.name = 'ImageLoadError';
  }
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function raceWithSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

export function pickCandidateHosts(hosts: string[], start: number, max?: number): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const host of hosts) {
    if (!host.trim() || seen.has(host)) {
      continue;
    }
    seen.add(host);
    unique.push(host);
  }
  if (!unique.length) {
    return [];
  }
  const normalizedStart = Number.isFinite(start)
    ? Math.trunc(start)
    : 0;
  const startIndex = ((normalizedStart % unique.length) + unique.length) % unique.length;
  const limit = Math.min(
    unique.length,
    Math.max(0, Math.floor(max ?? 3)),
  );
  const result: string[] = [];
  for (let index = 0; index < limit; index++) {
    result.push(unique[(startIndex + index) % unique.length] as string);
  }
  return result;
}

async function defaultDecodeBitmap(blob: Blob): Promise<DecodedSource> {
  if (typeof globalThis.createImageBitmap !== 'function') {
    throw new TypeError('createImageBitmap is unavailable');
  }
  const bitmap = await globalThis.createImageBitmap(blob);
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

function defaultLoadImageElement(
  url: string,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<DecodedSource> {
  return new Promise((resolve, reject) => {
    const image = new globalThis.Image();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: () => void;

    const cleanup = (): void => {
      signal.removeEventListener('abort', onAbort);
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      image.onload = null;
      image.onerror = null;
    };
    const finish = (callback: () => void): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      callback();
    };
    onAbort = (): void => {
      finish(() => {
        image.src = '';
        reject(createAbortError());
      });
    };

    image.crossOrigin = 'anonymous';
    image.onload = () => {
      finish(() => {
        resolve({
          source: image,
          width: image.naturalWidth || image.width,
          height: image.naturalHeight || image.height,
        });
      });
    };
    image.onerror = () => {
      finish(() => reject(new Error('图片元素加载失败')));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      onAbort();
      return;
    }
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        finish(() => {
          image.src = '';
          reject(new Error('图片元素加载超时'));
        });
      }, timeoutMs);
    }
    image.src = url;
  });
}

function defaultCreateCanvas(width: number, height: number): ImageCanvas {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function defaultGetContext(canvas: ImageCanvas): Pick<CanvasRenderingContext2D, 'drawImage'> | null {
  return canvas.getContext('2d');
}

export async function loadImagePage(
  input: ImagePageLoadInput,
  deps: ImagePageLoaderDeps = {},
): Promise<LoadedImagePage> {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const timeoutMs = deps.timeoutMs ?? 10_000;
  const createObjectUrl = deps.createObjectURL
    ?? ((blob: Blob) => globalThis.URL.createObjectURL(blob));
  const revokeObjectUrl = deps.revokeObjectURL
    ?? ((url: string) => globalThis.URL.revokeObjectURL(url));
  const decodeBitmap = deps.decodeBitmap ?? defaultDecodeBitmap;
  const createCanvas = deps.createCanvas ?? defaultCreateCanvas;
  const getContext = deps.getContext ?? defaultGetContext;
  const candidates = pickCandidateHosts(input.hosts, input.hostStart ?? 0);
  const num = getNum(input.scrambleId, input.photoId, input.filename);

  if (input.signal?.aborted) {
    throw createAbortError();
  }

  for (const host of candidates) {
    if (input.signal?.aborted) {
      throw createAbortError();
    }

    const attemptController = new AbortController();
    let externallyAborted = false;
    const onExternalAbort = (): void => {
      externallyAborted = true;
      attemptController.abort();
    };
    input.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = timeoutMs > 0
      ? setTimeout(() => attemptController.abort(), timeoutMs)
      : undefined;
    let sourceInfo: DecodedSource | null = null;
    let fallbackUrl: string | null = null;

    try {
      const url = buildPhotoUrl(host, input.photoId, input.filename);
      const responsePromise = Promise.resolve().then(() => fetchImpl(url, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: attemptController.signal,
      }));
      const response = await raceWithSignal(responsePromise, attemptController.signal);
      if (!response.ok) {
        continue;
      }
      const contentType = response.headers.get('content-type')?.trim().toLowerCase() ?? '';
      if (!contentType.startsWith('image/')) {
        continue;
      }
      const blob = await raceWithSignal(
        Promise.resolve().then(() => response.blob()),
        attemptController.signal,
      );

      if (num === 0 || input.filename.toLowerCase().endsWith('.gif')) {
        if (externallyAborted || input.signal?.aborted) {
          throw createAbortError();
        }
        const objectUrl = createObjectUrl(blob);
        let disposed = false;
        return {
          kind: 'image',
          num: 0,
          src: objectUrl,
          dispose: () => {
            if (disposed) {
              return;
            }
            disposed = true;
            try {
              revokeObjectUrl(objectUrl);
            }
            catch {
              // Object URL cleanup must be best-effort and idempotent.
            }
          },
        };
      }

      const decodePromise = Promise.resolve().then(() => decodeBitmap(blob));
      try {
        sourceInfo = await raceWithSignal(decodePromise, attemptController.signal);
      }
      catch {
        if (externallyAborted || input.signal?.aborted) {
          throw createAbortError();
        }
        if (attemptController.signal.aborted) {
          void decodePromise.then(
            (lateSource) => {
              try {
                lateSource.close?.();
              }
              catch {
                // Late bitmap cleanup is best-effort.
              }
            },
            () => {},
          );
          continue;
        }
        fallbackUrl = createObjectUrl(blob);
        const fallback = fallbackUrl;
        const fallbackPromise = deps.loadImageElement
          ? Promise.resolve().then(() => deps.loadImageElement?.(fallback) as Promise<DecodedSource>)
          : defaultLoadImageElement(fallback, timeoutMs, attemptController.signal);
        sourceInfo = deps.loadImageElement
          ? await raceWithSignal(fallbackPromise, attemptController.signal)
          : await fallbackPromise;
      }

      if (externallyAborted || input.signal?.aborted) {
        throw createAbortError();
      }
      const canvas = createCanvas(sourceInfo.width, sourceInfo.height);
      const context = getContext(canvas);
      if (!context) {
        continue;
      }
      drawScrambled(
        context,
        sourceInfo.source,
        sourceInfo.width,
        sourceInfo.height,
        num,
      );
      if (externallyAborted || input.signal?.aborted) {
        throw createAbortError();
      }
      return {
        kind: 'canvas',
        num,
        canvas,
        dispose: () => {},
      };
    }
    catch {
      if (externallyAborted || input.signal?.aborted) {
        throw createAbortError();
      }
      // Candidate failures fall through to the next host.
    }
    finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      input.signal?.removeEventListener('abort', onExternalAbort);
      if (sourceInfo?.close) {
        try {
          sourceInfo.close();
        }
        catch {
          // Closing a decoded bitmap must not mask the result or another candidate.
        }
      }
      if (fallbackUrl) {
        try {
          revokeObjectUrl(fallbackUrl);
        }
        catch {
          // Object URL cleanup is best-effort.
        }
      }
    }
  }

  throw new ImageLoadError('图片加载失败');
}
