import type { HistoryEntry } from '~/types/jm';
import { HISTORY_KEY, HISTORY_LIMIT } from '#shared/jm/constants';
import { isCanonicalId } from '#shared/jm/ids';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : globalThis.localStorage;
  }
  catch {
    return null;
  }
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined
    ? getDefaultStorage()
    : storage;
}

function isValidEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Partial<HistoryEntry>;
  return isCanonicalId(candidate.jmId)
    && typeof candidate.name === 'string'
    && candidate.name.trim().length > 0
    && typeof candidate.visitedAt === 'number'
    && Number.isFinite(candidate.visitedAt)
    && candidate.visitedAt > 0;
}

export function sanitizeHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const deduplicated = new Map<string, HistoryEntry>();
  for (const item of raw) {
    if (!isValidEntry(item)) {
      continue;
    }
    const clean: HistoryEntry = {
      jmId: item.jmId,
      name: item.name.trim(),
      visitedAt: item.visitedAt,
    };
    const existing = deduplicated.get(clean.jmId);
    if (!existing || clean.visitedAt > existing.visitedAt) {
      deduplicated.set(clean.jmId, clean);
    }
  }
  return [
    ...deduplicated.values(),
  ]
    .sort((left, right) => right.visitedAt - left.visitedAt || left.jmId.localeCompare(right.jmId))
    .slice(0, HISTORY_LIMIT);
}

export function loadHistory(storage?: StorageLike | null): HistoryEntry[] {
  try {
    const target = resolveStorage(storage);
    if (!target) {
      return [];
    }
    const raw = target.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }
    return sanitizeHistory(JSON.parse(raw));
  }
  catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[], storage?: StorageLike | null): boolean {
  try {
    const target = resolveStorage(storage);
    if (!target) {
      return false;
    }
    target.setItem(HISTORY_KEY, JSON.stringify(sanitizeHistory(entries)));
    return true;
  }
  catch {
    return false;
  }
}

export function upsertHistory(entries: HistoryEntry[], incoming: HistoryEntry): HistoryEntry[] {
  if (!isValidEntry(incoming)) {
    return sanitizeHistory(entries);
  }
  const clean: HistoryEntry = {
    jmId: incoming.jmId,
    name: incoming.name.trim(),
    visitedAt: incoming.visitedAt,
  };
  return sanitizeHistory([
    ...entries.filter(item => item.jmId !== clean.jmId),
    clean,
  ]);
}

export function removeHistory(entries: HistoryEntry[], jmId: string): HistoryEntry[] {
  return entries.filter(item => item.jmId !== jmId);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatVisitedAt(visitedAt: number): string {
  if (!Number.isFinite(visitedAt) || visitedAt <= 0) {
    return '';
  }
  const date = new Date(visitedAt);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
