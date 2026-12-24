import {
  API_DOMAINS,
  APP_CONTENT_SECRET,
  APP_USER_AGENT,
  DEFAULT_APP_VERSION,
  DEFAULT_SCRAMBLE_ID,
  IMG_DOMAINS,
  MAX_DOMAIN_ATTEMPTS,
  REQUEST_TIMEOUT_MS,
} from '#shared/jm/constants';
import { createToken, createTokenParam } from '#shared/jm/crypto';
import { isCanonicalId } from '#shared/jm/ids';

export interface ServerDeps {
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

export interface ScrambleSuccessBody {
  scrambleId: number;
  fallback: boolean;
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export interface ScrambleResult {
  status: 200 | 400;
  body: ScrambleSuccessBody | ErrorBody;
}

export interface CoverResult {
  status: 200 | 400 | 404 | 502;
  contentType?: string;
  body: Uint8Array | ErrorBody;
}

type CoverAttempt
  = | { kind: 'ok'; contentType: string; body: Uint8Array }
    | { kind: 'not_found' }
    | { kind: 'failed' };

const COVER_PREFERRED_HOST = 'cdn-msp.jmapiproxy1.cc';

function errorResult<S extends 400 | 404 | 502>(status: S, code: string, message: string) {
  return {
    status,
    body: {
      error: { code, message },
    },
  };
}

function uniqueHosts(hosts: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const host of hosts) {
    if (host && !seen.has(host)) {
      seen.add(host);
      result.push(host);
    }
  }
  return result;
}

export function extractScrambleId(html: string): number | null {
  const match = /var\s+scramble_id\s*=\s*(\d+)\s*;/.exec(html);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function attemptWithTimeout<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const succeed = (value: T) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      reject(error);
    };
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        controller.abort();
        fail(new DOMException('The operation was aborted.', 'AbortError'));
      }, timeoutMs);
    }
    try {
      Promise.resolve(run(controller.signal)).then(succeed, fail);
    }
    catch (error) {
      fail(error);
    }
  });
}

export function createServerServices(deps: ServerDeps = {}) {
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;

  async function fetchScramble(domain: string, id: string): Promise<number | null> {
    const ts = Math.floor(now() / 1000);
    const url = `https://${domain}/chapter_view_template?id=${id}&mode=vertical&page=0&app_img_shunt=1&express=off&v=${ts}`;
    const headers = {
      'token': createToken(ts, APP_CONTENT_SECRET),
      'tokenparam': createTokenParam(ts, DEFAULT_APP_VERSION),
      'user-agent': APP_USER_AGENT,
    };
    return attemptWithTimeout(timeoutMs, async (signal) => {
      const response = await fetchImpl(url, { headers, signal });
      if (response.status !== 200) {
        return null;
      }
      const html = await response.text();
      return extractScrambleId(html);
    });
  }

  async function fetchCover(host: string, id: string): Promise<CoverAttempt> {
    const url = `https://${host}/media/albums/${id}.jpg`;
    const headers = { 'user-agent': APP_USER_AGENT };
    return attemptWithTimeout(timeoutMs, async (signal) => {
      const response = await fetchImpl(url, { headers, signal });
      if (response.status === 404) {
        return { kind: 'not_found' };
      }
      if (!response.ok) {
        return { kind: 'failed' };
      }
      const rawContentType = response.headers?.get?.('content-type') ?? '';
      const contentType = (rawContentType.split(';')[0] ?? '').trim().toLowerCase();
      if (!contentType.startsWith('image/')) {
        return { kind: 'failed' };
      }
      const buffer = await response.arrayBuffer();
      return {
        kind: 'ok',
        contentType,
        body: new Uint8Array(buffer),
      };
    });
  }

  return {
    async getScramble(id: string): Promise<ScrambleResult> {
      if (!isCanonicalId(id)) {
        return errorResult(400, 'INVALID_ID', '无效的章节 ID');
      }
      const domains = API_DOMAINS.slice(0, MAX_DOMAIN_ATTEMPTS);
      for (const domain of domains) {
        try {
          const scrambleId = await fetchScramble(domain, id);
          if (scrambleId !== null) {
            return {
              status: 200,
              body: { scrambleId, fallback: false },
            };
          }
        }
        catch {
          continue;
        }
      }
      return {
        status: 200,
        body: { scrambleId: DEFAULT_SCRAMBLE_ID, fallback: true },
      };
    },

    async getCover(id: string): Promise<CoverResult> {
      if (!isCanonicalId(id)) {
        return errorResult(400, 'INVALID_ID', '无效的漫画 ID');
      }
      const hosts = uniqueHosts([COVER_PREFERRED_HOST, ...IMG_DOMAINS])
        .slice(0, MAX_DOMAIN_ATTEMPTS);
      let allNotFound = true;
      for (const host of hosts) {
        try {
          const attempt = await fetchCover(host, id);
          if (attempt.kind === 'ok') {
            return {
              status: 200,
              contentType: attempt.contentType,
              body: attempt.body,
            };
          }
          if (attempt.kind !== 'not_found') {
            allNotFound = false;
          }
        }
        catch {
          allNotFound = false;
        }
      }
      if (allNotFound) {
        return errorResult(404, 'COVER_NOT_FOUND', '未找到封面');
      }
      return errorResult(502, 'COVER_UNAVAILABLE', '封面暂不可用');
    },
  };
}
