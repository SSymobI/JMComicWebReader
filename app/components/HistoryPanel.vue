<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { formatVisitedAt } from '@/lib/history/storage';
import { useHistoryStore } from '@/stores/history';
import ClearHistoryDialog from './ClearHistoryDialog.vue';

const history = useHistoryStore();
const dialogOpen = ref(false);

onMounted(() => {
  history.init();
});

function confirmClear(): void {
  history.clear();
}
</script>

<template>
  <section class="history-panel w-full rounded-[14px] border border-line bg-surface p-5 text-left shadow-[0_6px_24px_rgba(17,24,39,0.06)] max-[480px]:p-4" aria-labelledby="history-panel-title">
    <div class="history-panel__header mb-3 flex items-center justify-between gap-3">
      <h2 id="history-panel-title" class="history-panel__title text-base font-bold text-primary-text">
        浏览记录
      </h2>
      <button
        v-if="history.entries.length > 0"
        type="button"
        class="history-panel__clear min-h-8 cursor-pointer border-0 bg-transparent px-2 text-[13px] font-semibold text-brand-hover"
        @click="dialogOpen = true"
      >
        清空全部
      </button>
    </div>

    <p v-if="history.entries.length === 0" class="history-panel__empty m-0 px-2 py-7 text-center text-sm text-secondary-text">
      暂无浏览记录
    </p>

    <ul v-else class="history-panel__list m-0 flex max-h-[360px] list-none flex-col gap-2 overflow-y-auto p-0">
      <li
        v-for="entry in history.entries"
        :key="entry.jmId"
        class="history-panel__item flex items-stretch gap-2"
      >
        <NuxtLink :to="`/album/${entry.jmId}`" class="history-panel__link flex min-w-0 flex-1 flex-col gap-1 rounded-[10px] border border-line px-3 py-2.5 text-primary-text no-underline transition-[border-color,background-color] duration-150 ease-linear hover:border-brand-soft hover:bg-danger-soft">
          <span class="history-panel__meta flex min-w-0 flex-wrap items-baseline gap-2">
            <span class="history-panel__id shrink-0 text-xs font-bold text-brand-hover">JM{{ entry.jmId }}</span>
            <span class="history-panel__name min-w-0 overflow-hidden text-sm font-semibold text-ellipsis whitespace-nowrap max-[480px]:overflow-visible max-[480px]:whitespace-normal max-[480px]:break-words">{{ entry.name }}</span>
          </span>
          <time class="history-panel__time text-xs text-secondary-text">
            {{ formatVisitedAt(entry.visitedAt) }}
          </time>
        </NuxtLink>
        <button
          type="button"
          class="history-panel__delete min-w-11 shrink-0 cursor-pointer rounded-[10px] border border-line bg-surface px-2 text-[13px] text-secondary-text hover:border-brand-soft hover:text-brand-hover"
          :aria-label="`删除 ${entry.name}（JM${entry.jmId}）的浏览记录`"
          @click="history.remove(entry.jmId)"
        >
          删除
        </button>
      </li>
    </ul>

    <ClearHistoryDialog
      v-model:show="dialogOpen"
      @confirm="confirmClear"
    />
  </section>
</template>
