import type { Chapter } from '@/types/jm';

export interface ChapterNav {
  hasMultiple: boolean;
  currentIndex: number;
  prev: Chapter | null;
  next: Chapter | null;
}

export function buildChapterNav(chapters: Chapter[], currentId: string): ChapterNav {
  const currentIndex = chapters.findIndex(chapter => chapter.id === currentId);
  return {
    hasMultiple: chapters.length > 1,
    currentIndex,
    prev: currentIndex > 0
      ? chapters[currentIndex - 1] ?? null
      : null,
    next: currentIndex >= 0 && currentIndex < chapters.length - 1
      ? chapters[currentIndex + 1] ?? null
      : null,
  };
}
