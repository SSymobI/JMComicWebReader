export type ApiErrorCode
  = | 'INVALID_INPUT'
    | 'INVALID_ID'
    | 'NOT_FOUND'
    | 'UNAVAILABLE'
    | 'STRUCTURE_ERROR'
    | 'CHAPTER_EMPTY';

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  cause?: unknown;
}

export interface Chapter {
  id: string;
  name: string;
  sort: number;
  index: number;
}

export interface AlbumDetail {
  id: string;
  name: string;
  authors: string[];
  tags: string[];
  description: string;
  likes: number;
  views: number;
  pageCount: number;
  commentCount: number;
  chapters: Chapter[];
  isSingleChapter: boolean;
}

export interface ChapterContent {
  photoId: string;
  albumId: string;
  name: string;
  images: string[];
}

export interface JmConfig {
  apiDomains: string[];
  imgHosts: string[];
  appVersion: string;
  fetchedAt: number;
  fallback: boolean;
}

export interface HistoryEntry {
  jmId: string;
  name: string;
  visitedAt: number;
}

export type CachedChapter = ChapterContent & {
  scrambleId: number;
  scrambleFallback: boolean;
};
