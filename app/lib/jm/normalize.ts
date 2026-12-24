import type { AlbumDetail, ApiErrorCode, Chapter, ChapterContent } from '~/types/jm';
import { canonicalizeId } from '#shared/jm/ids';
import { JmApiError } from './errors';

function structureError(message: string): JmApiError {
  return new JmApiError('STRUCTURE_ERROR' as ApiErrorCode, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseNonNegativeInt(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0
      ? Math.floor(value)
      : 0;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const cleaned = value.replace(/[,\s]/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return 0;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed)
    ? Math.floor(parsed)
    : 0;
}

function normalizeText(value: unknown): string {
  return typeof value === 'string'
    ? value.trim()
    : '';
}

function splitListText(value: string): string[] {
  return value
    .trim()
    .split(/[\s,]+/)
    .map(part => part.trim())
    .filter(Boolean);
}

function normalizeStringList(value: unknown): string[] {
  const source = typeof value === 'string'
    ? [value]
    : Array.isArray(value)
      ? value
      : [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    if (typeof item !== 'string') {
      continue;
    }
    for (const part of splitListText(item)) {
      if (!seen.has(part)) {
        seen.add(part);
        result.push(part);
      }
    }
  }
  return result;
}

function parseChapterSort(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? Math.trunc(value)
      : 0;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed)
      ? Math.trunc(parsed)
      : 0;
  }
  return 0;
}

export function normalizeAlbum(raw: unknown, requestedId?: string): AlbumDetail {
  if (!isRecord(raw)) {
    throw structureError('漫画数据不是对象');
  }
  const id = canonicalizeId(raw.id) ?? canonicalizeId(requestedId);
  const name = normalizeText(raw.name);
  if (!id || !name) {
    throw structureError('漫画数据缺少合法 ID 或名称');
  }
  if (raw.series !== undefined && !Array.isArray(raw.series)) {
    throw structureError('漫画章节字段不是数组');
  }
  const rawSeries = Array.isArray(raw.series)
    ? raw.series
    : [];
  const chapters: Chapter[] = [];
  const seenIds = new Set<string>();
  const normalizedChapters = rawSeries
    .map((item) => {
      if (!isRecord(item)) {
        return null;
      }
      const chapterId = canonicalizeId(item.id);
      if (!chapterId) {
        return null;
      }
      const sort = parseChapterSort(item.sort);
      const chapterName = normalizeText(item.name) || `第${sort || 1}话`;
      return {
        id: chapterId,
        name: chapterName,
        sort,
        index: 0,
      };
    })
    .filter((item): item is Chapter => item !== null)
    .sort((left, right) => left.sort - right.sort || Number(left.id) - Number(right.id));

  for (const chapter of normalizedChapters) {
    if (seenIds.has(chapter.id)) {
      continue;
    }
    seenIds.add(chapter.id);
    chapters.push({ ...chapter, index: chapters.length });
  }
  if (chapters.length === 0) {
    chapters.push({ id, name, sort: 1, index: 0 });
  }
  return {
    id,
    name,
    authors: normalizeStringList(raw.author),
    tags: normalizeStringList(raw.tags),
    description: typeof raw.description === 'string'
      ? raw.description.trim()
      : '',
    likes: parseNonNegativeInt(raw.likes),
    views: parseNonNegativeInt(raw.total_views),
    pageCount: parseNonNegativeInt(raw.total_photos),
    commentCount: parseNonNegativeInt(raw.comment_total),
    chapters,
    isSingleChapter: chapters.length <= 1,
  };
}

export function normalizeChapter(raw: unknown, requestedId: string): ChapterContent {
  if (!isRecord(raw) || !Array.isArray(raw.images)) {
    throw structureError('章节数据缺少图片数组');
  }
  const photoId = canonicalizeId(raw.id) ?? canonicalizeId(requestedId);
  if (!photoId) {
    throw structureError('章节缺少合法 ID');
  }
  let seriesId = '0';
  const rawSeries = raw.series_id;
  if (
    rawSeries !== undefined
    && rawSeries !== null
    && rawSeries !== 0
    && !(typeof rawSeries === 'string' && (rawSeries.trim() === '' || rawSeries.trim() === '0'))
  ) {
    const canonical = canonicalizeId(rawSeries);
    if (!canonical) {
      throw structureError('章节所属漫画 ID 非法');
    }
    seriesId = canonical;
  }
  if (raw.name !== undefined && raw.name !== null && typeof raw.name !== 'string') {
    throw structureError('章节名称不是字符串');
  }
  const name = typeof raw.name === 'string' && raw.name.trim()
    ? raw.name.trim()
    : `章节 ${photoId}`;
  const images = raw.images
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean);
  if (images.length === 0) {
    throw new JmApiError('CHAPTER_EMPTY', '章节暂无可用图片');
  }
  const albumId = seriesId === '0' || seriesId === photoId
    ? photoId
    : seriesId;
  return { photoId, albumId, name, images };
}

export function normalizeSetting(raw: unknown): { imgHost: string | null; appVersion: string | null } {
  if (!isRecord(raw)) {
    return { imgHost: null, appVersion: null };
  }
  const decoded = isRecord(raw.model_data)
    ? raw.model_data
    : raw;
  const rawHost = decoded.img_host;
  let imgHost: string | null = null;
  if (typeof rawHost === 'string') {
    const cleaned = rawHost
      .trim()
      .replace(/^https?:\/\//i, '')
      .split(/[/?#]/, 1)[0]
      ?.replace(/:\d+$/, '')
      .toLowerCase() ?? '';
    if (cleaned && !/\s/.test(cleaned)) {
      imgHost = cleaned;
    }
  }
  const rawVersion = decoded.jm3_version;
  let appVersion: string | null = null;
  if (typeof rawVersion === 'string' && rawVersion.trim()) {
    appVersion = rawVersion.trim();
  }
  else if (typeof rawVersion === 'number' && Number.isFinite(rawVersion)) {
    appVersion = String(rawVersion);
  }
  return { imgHost, appVersion };
}
