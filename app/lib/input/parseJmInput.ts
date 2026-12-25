import { canonicalizeId } from '#shared/jm/ids';

function extractEmbeddedJmId(value: string): string | null {
  const explicit = /(?:^|[^a-z0-9])jm\s*(\d+)(?![a-z0-9])/i.exec(value);
  if (explicit?.[1]) {
    const id = canonicalizeId(explicit[1]);
    return id ?? null;
  }
  if (!/\p{L}/u.test(value)) {
    return null;
  }
  const groups = value.match(/\d+/g);
  if (!groups || groups.length < 2) {
    return null;
  }
  return canonicalizeId(groups.join(''));
}

export function parseJmInput(raw: string): { ok: true; id: string } | { ok: false } {
  const value = raw.trim();
  if (!value) {
    return { ok: false };
  }
  if (/^\d+$/.test(value)) {
    const id = canonicalizeId(value);
    return id
      ? { ok: true, id }
      : { ok: false };
  }
  const jmMatch = /^jm\s*(\d+)$/i.exec(value);
  if (jmMatch) {
    const id = canonicalizeId(jmMatch[1]);
    return id
      ? { ok: true, id }
      : { ok: false };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    }
    catch {
      return { ok: false };
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { ok: false };
    }
    const pathMatch = /^\/(?:album|albums|photo|photos)\/(\d+)\/?$/.exec(url.pathname);
    if (pathMatch) {
      const id = canonicalizeId(pathMatch[1]);
      return id
        ? { ok: true, id }
        : { ok: false };
    }
    const queryId = url.searchParams.get('id');
    if (queryId !== null && /^\d+$/.test(queryId)) {
      const id = canonicalizeId(queryId);
      return id
        ? { ok: true, id }
        : { ok: false };
    }
    return { ok: false };
  }
  const extractedId = extractEmbeddedJmId(value);
  return extractedId
    ? { ok: true, id: extractedId }
    : { ok: false };
}
