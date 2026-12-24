import type { JmConfig } from '~/types/jm';
import { IMG_DOMAINS } from '#shared/jm/constants';

function normalizeHost(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function uniqueHosts(values: Array<string | null | undefined>): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== 'string') {
      continue;
    }
    const host = normalizeHost(value);
    if (host && !seen.has(host)) {
      seen.add(host);
      result.push(host);
    }
  }
  return result;
}

export function buildImageHosts(config: JmConfig | null): string[] {
  return uniqueHosts([
    ...(config?.imgHosts ?? []),
    ...IMG_DOMAINS,
  ]);
}

export function buildAlbumImageUrl(host: string, albumId: string): string {
  return `https://${host}/media/albums/${albumId}.jpg`;
}

export function buildPhotoUrl(host: string, photoId: string, filename: string): string {
  return `https://${host}/media/photos/${photoId}/${filename}`;
}

export function pickDomainCandidates(domains: string[], preferred: string | null): string[] {
  return uniqueHosts([preferred, ...domains]).slice(0, 3);
}
