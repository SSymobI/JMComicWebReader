import type { JmConfig } from '~/types/jm';
import { describe, expect, it } from 'vitest';
import { IMG_DOMAINS } from '#shared/jm/constants';
import {
  buildAlbumImageUrl,
  buildImageHosts,
  buildPhotoUrl,
  pickDomainCandidates,
} from '@/lib/jm/urls';

describe('jm urls', () => {
  it('builds album and photo urls', () => {
    expect(buildAlbumImageUrl('cdn.example.com', '404884')).toBe(
      'https://cdn.example.com/media/albums/404884.jpg',
    );
    expect(buildPhotoUrl('cdn.example.com', '413446', '00001.webp')).toBe(
      'https://cdn.example.com/media/photos/413446/00001.webp',
    );
  });

  it('puts configured image hosts first and deduplicates built-ins', () => {
    const config = {
      apiDomains: [],
      imgHosts: ['custom.example.com', IMG_DOMAINS[0]!],
      appVersion: '1',
      fetchedAt: 1,
      fallback: false,
    } satisfies JmConfig;
    const hosts = buildImageHosts(config);
    expect(hosts.slice(0, 3)).toEqual(['custom.example.com', IMG_DOMAINS[0], IMG_DOMAINS[1]]);
    expect(new Set(hosts).size).toBe(hosts.length);
    expect(buildImageHosts(null)).toEqual(IMG_DOMAINS);
    expect(buildImageHosts({
      ...config,
      imgHosts: ['', '  '],
    })).toEqual(IMG_DOMAINS);
  });

  it('picks preferred domain first, deduplicates and caps at three', () => {
    expect(pickDomainCandidates(['a', 'b', 'c', 'd'], 'c')).toEqual(['c', 'a', 'b']);
    expect(pickDomainCandidates(['a', 'b', 'c'], 'x')).toEqual(['x', 'a', 'b']);
    expect(pickDomainCandidates(['a', 'b'], null)).toEqual(['a', 'b']);
    expect(pickDomainCandidates(['', ' a ', 'a'], '')).toEqual(['a']);
  });
});
