import type { AlbumDetail, ChapterContent, JmConfig } from '~/types/jm';
import {
  API_DOMAINS,
  APP_TOKEN_SECRET,
  DEFAULT_APP_VERSION,
  DEFAULT_SCRAMBLE_ID,
  IMG_DOMAINS,
  MAX_DOMAIN_ATTEMPTS,
  REQUEST_TIMEOUT_MS,
  SETTING_TTL_MS,
} from '#shared/jm/constants';
import {
  createToken,
  createTokenParam,
  decodeApiEnvelope,
} from '#shared/jm/crypto';
import { canonicalizeId, isCanonicalId } from '#shared/jm/ids';
import { JmApiError } from './errors';
import { normalizeAlbum, normalizeChapter, normalizeSetting } from './normalize';
import { buildImageHosts, pickDomainCandidates } from './urls';

export interface JmAdapterDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export interface ResolveAlbumResult {
  album: AlbumDetail;
  highlightChapterId: string | null;
}

export interface JmAdapter {
  getConfig: (force?: boolean) => Promise<JmConfig>;
  getCachedConfig: () => JmConfig | null;
  fetchAlbum: (id: string, signal?: AbortSignal) => Promise<AlbumDetail>;
  resolveAlbumByInput: (requestedId: string, signal?: AbortSignal) => Promise<ResolveAlbumResult>;
  fetchChapter: (photoId: string, signal?: AbortSignal) => Promise<ChapterContent>;
  getScrambleId: (photoId: string, signal?: AbortSignal) => Promise<{ scrambleId: number; fallback: boolean }>;
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'name' in error
    && (error as { name?: unknown }).name === 'AbortError';
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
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

function createAttemptSignal(
  external: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (external) {
    external.addEventListener('abort', onAbort, { once: true });
  }
  const timer = timeoutMs > 0
    ? setTimeout(() => controller.abort(), timeoutMs)
    : undefined;
  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      external?.removeEventListener('abort', onAbort);
    },
  };
}

function toApiError(error: unknown): JmApiError {
  if (error instanceof JmApiError) {
    return error;
  }
  return new JmApiError(
    'UNAVAILABLE',
    isAbortError(error)
      ? '请求超时'
      : '接口暂不可用',
    error,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createJmAdapter(deps: JmAdapterDeps = {}): JmAdapter {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;
  let cachedConfig: JmConfig | null = null;
  let preferredDomain: string | null = null;
  let pendingConfig: Promise<JmConfig> | null = null;

  function createFallbackConfig(): JmConfig {
    return {
      apiDomains: [...API_DOMAINS],
      imgHosts: [...IMG_DOMAINS],
      appVersion: DEFAULT_APP_VERSION,
      fetchedAt: now(),
      fallback: true,
    };
  }

  function buildInit(
    ts: number,
    appVersion: string,
    signal: AbortSignal,
  ): RequestInit {
    return {
      headers: {
        token: createToken(ts, APP_TOKEN_SECRET),
        tokenparam: createTokenParam(ts, appVersion),
        Accept: 'application/json',
      },
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal,
    };
  }

  async function requestWithFallback<T>(
    path: string,
    signal: AbortSignal | undefined,
    normalize: (data: unknown) => T,
  ): Promise<T> {
    const configuredDomains = cachedConfig?.apiDomains?.length
      ? cachedConfig.apiDomains
      : API_DOMAINS;
    const domains = pickDomainCandidates(configuredDomains, preferredDomain);
    let lastError: JmApiError | null = null;
    for (const domain of domains) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      const ts = Math.floor(now() / 1000);
      const appVersion = cachedConfig?.appVersion ?? DEFAULT_APP_VERSION;
      const attempt = createAttemptSignal(signal, timeoutMs);
      try {
        const response = await abortable(
          fetchImpl(`https://${domain}${path}`, buildInit(ts, appVersion, attempt.signal)),
          attempt.signal,
        );
        const text = await abortable(response.text(), attempt.signal);
        if (!response.ok) {
          if (response.status === 404) {
            throw new JmApiError('NOT_FOUND', '未找到请求的资源');
          }
          throw new JmApiError('UNAVAILABLE', `HTTP ${response.status}`);
        }
        const decoded = decodeApiEnvelope(text, ts);
        if (decoded.status === 'not_found') {
          throw new JmApiError('NOT_FOUND', '未找到请求的资源');
        }
        if (decoded.status === 'retryable') {
          throw new JmApiError('UNAVAILABLE', `接口响应异常：${decoded.reason}`);
        }
        const result = normalize(decoded.data);
        preferredDomain = domain;
        return result;
      }
      catch (error) {
        if (signal?.aborted) {
          throw createAbortError();
        }
        if (error instanceof JmApiError && error.code === 'NOT_FOUND') {
          throw error;
        }
        lastError = toApiError(error);
      }
      finally {
        attempt.cleanup();
      }
    }
    throw lastError ?? new JmApiError('UNAVAILABLE', '接口暂不可用');
  }

  async function loadConfig(): Promise<JmConfig> {
    const domains = API_DOMAINS.slice(0, MAX_DOMAIN_ATTEMPTS);
    for (const domain of domains) {
      const ts = Math.floor(now() / 1000);
      const appVersion = cachedConfig?.appVersion ?? DEFAULT_APP_VERSION;
      const attempt = createAttemptSignal(undefined, timeoutMs);
      try {
        const response = await abortable(
          fetchImpl(`https://${domain}/setting`, buildInit(ts, appVersion, attempt.signal)),
          attempt.signal,
        );
        const text = await abortable(response.text(), attempt.signal);
        if (!response.ok) {
          continue;
        }
        const decoded = decodeApiEnvelope(text, ts);
        if (decoded.status !== 'ok') {
          continue;
        }
        const setting = normalizeSetting(decoded.data);
        const imgHosts = buildImageHosts({
          apiDomains: [...API_DOMAINS],
          imgHosts: setting.imgHost
            ? [setting.imgHost]
            : [],
          appVersion: setting.appVersion ?? DEFAULT_APP_VERSION,
          fetchedAt: now(),
          fallback: false,
        });
        return {
          apiDomains: [...API_DOMAINS],
          imgHosts,
          appVersion: setting.appVersion ?? DEFAULT_APP_VERSION,
          fetchedAt: now(),
          fallback: false,
        };
      }
      catch {
        continue;
      }
      finally {
        attempt.cleanup();
      }
    }
    return createFallbackConfig();
  }

  const adapter: JmAdapter = {
    getConfig(force = false) {
      if (pendingConfig) {
        return pendingConfig;
      }
      if (!force && cachedConfig && now() - cachedConfig.fetchedAt < SETTING_TTL_MS) {
        return Promise.resolve(cachedConfig);
      }
      const request = loadConfig()
        .then((config) => {
          cachedConfig = config;
          return config;
        })
        .finally(() => {
          if (pendingConfig === request) {
            pendingConfig = null;
          }
        });
      pendingConfig = request;
      return request;
    },

    getCachedConfig() {
      return cachedConfig;
    },

    async fetchAlbum(id, signal) {
      if (!isCanonicalId(id)) {
        throw new JmApiError('INVALID_ID', '无效的漫画 ID');
      }
      return requestWithFallback(`/album?id=${id}`, signal, data => normalizeAlbum(data, id));
    },

    async resolveAlbumByInput(requestedId, signal) {
      if (!isCanonicalId(requestedId)) {
        throw new JmApiError('INVALID_ID', '无效的漫画 ID');
      }
      const first = await requestWithFallback(`/album?id=${requestedId}`, signal, (data) => {
        const raw = data as Record<string, unknown>;
        const rawSeries = raw.series_id;
        const hasSeries = rawSeries !== undefined
          && rawSeries !== null
          && rawSeries !== 0
          && !(typeof rawSeries === 'string' && (rawSeries.trim() === '' || rawSeries.trim() === '0'));
        if (hasSeries) {
          const seriesId = canonicalizeId(rawSeries);
          if (!seriesId) {
            throw new JmApiError('STRUCTURE_ERROR', '所属漫画 ID 非法');
          }
          const rawId = canonicalizeId(raw.id) ?? requestedId;
          if (seriesId !== rawId) {
            return { album: null as AlbumDetail | null, seriesId };
          }
        }
        return {
          album: normalizeAlbum(raw, requestedId),
          seriesId: null,
        };
      });
      let album: AlbumDetail;
      let highlight: string | null = null;
      if (first.seriesId) {
        album = await adapter.fetchAlbum(first.seriesId, signal);
        highlight = requestedId;
      }
      else {
        album = first.album as AlbumDetail;
        if (album.id !== requestedId && album.chapters.some(chapter => chapter.id === requestedId)) {
          highlight = requestedId;
        }
      }
      if (highlight && !album.chapters.some(chapter => chapter.id === highlight)) {
        highlight = null;
      }
      return { album, highlightChapterId: highlight };
    },

    async fetchChapter(photoId, signal) {
      if (!isCanonicalId(photoId)) {
        throw new JmApiError('INVALID_ID', '无效的章节 ID');
      }
      return requestWithFallback(
        `/chapter?id=${photoId}`,
        signal,
        data => normalizeChapter(data, photoId),
      );
    },

    async getScrambleId(photoId, signal) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      const fallback = { scrambleId: DEFAULT_SCRAMBLE_ID, fallback: true };
      const attempt = createAttemptSignal(signal, timeoutMs);
      try {
        const response = await abortable(
          fetchImpl(`/api/scramble/${photoId}`, {
            signal: attempt.signal,
            credentials: 'omit',
          }),
          attempt.signal,
        );
        const text = await abortable(response.text(), attempt.signal);
        if (!response.ok) {
          return fallback;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        }
        catch {
          return fallback;
        }
        if (
          isRecord(parsed)
          && typeof parsed.scrambleId === 'number'
          && Number.isInteger(parsed.scrambleId)
          && parsed.scrambleId > 0
          && typeof parsed.fallback === 'boolean'
        ) {
          return { scrambleId: parsed.scrambleId, fallback: parsed.fallback };
        }
        return fallback;
      }
      catch {
        if (signal?.aborted) {
          throw createAbortError();
        }
        return fallback;
      }
      finally {
        attempt.cleanup();
      }
    },
  };
  return adapter;
}
