import type { HistoryEntry } from '@/types/jm';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { isCanonicalId } from '#shared/jm/ids';
import {
  loadHistory,
  removeHistory,
  saveHistory,
  upsertHistory,
} from '@/lib/history/storage';

export const useHistoryStore = defineStore('history', () => {
  const entries = ref<HistoryEntry[]>([]);
  const initialized = ref(false);

  function persist(): void {
    try {
      saveHistory(entries.value);
    }
    catch {
      // Persistence failures must not discard the in-memory history.
    }
  }

  function init(): void {
    if (initialized.value) {
      return;
    }
    entries.value = loadHistory();
    initialized.value = true;
  }

  function record(jmId: string, name: string, visitedAt = Date.now()): void {
    if (!initialized.value) {
      init();
    }
    const cleanName = name.trim();
    if (!isCanonicalId(jmId) || !cleanName) {
      return;
    }
    entries.value = upsertHistory(entries.value, {
      jmId,
      name: cleanName,
      visitedAt,
    });
    persist();
  }

  function remove(jmId: string): void {
    entries.value = removeHistory(entries.value, jmId);
    persist();
  }

  function clear(): void {
    entries.value = [];
    persist();
  }

  return {
    entries,
    initialized,
    init,
    record,
    remove,
    clear,
  };
});
