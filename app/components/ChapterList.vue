<script setup lang="ts">
import type { Chapter } from '@/types/jm';
import { nextTick, watch } from 'vue';

const props = defineProps<{
  chapters: Chapter[];
  activeChapterId?: string | null;
}>();

const itemRefs = new Map<string, HTMLElement>();

function setItemRef(id: string, element: unknown): void {
  if (element instanceof HTMLElement) {
    itemRefs.set(id, element);
  }
  else {
    itemRefs.delete(id);
  }
}

async function scrollActiveIntoView(): Promise<void> {
  if (!props.activeChapterId) {
    return;
  }
  await nextTick();
  const element = itemRefs.get(props.activeChapterId);
  if (element && typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ block: 'center' });
  }
}

watch(
  () => [props.activeChapterId, props.chapters] as const,
  () => {
    void scrollActiveIntoView();
  },
  { immediate: true },
);
</script>

<template>
  <nav class="chapter-list min-w-0" aria-label="章节列表">
    <ol class="chapter-list__items m-0 grid list-none grid-cols-2 gap-1 p-0">
      <li
        v-for="chapter in chapters"
        :key="chapter.id"
        :ref="element => setItemRef(chapter.id, element)"
        class="chapter-list__item min-w-0"
      >
        <NuxtLink
          :to="`/read/${chapter.id}`"
          :aria-current="chapter.id === activeChapterId ? 'true' : undefined"
          class="chapter-list__link flex h-full min-h-10 min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm leading-[1.4] text-[#374151] no-underline [overflow-wrap:anywhere]"
          :class="chapter.id === activeChapterId ? 'chapter-list__link--active bg-brand/10 font-bold text-brand-hover hover:bg-brand/10' : 'hover:bg-subtle-bg'"
        >
          <span class="chapter-list__index min-w-6 shrink-0 basis-auto text-xs text-muted tabular-nums" aria-hidden="true">{{ chapter.index + 1 }}</span>
          <span class="chapter-list__name min-w-0">{{ chapter.name }}</span>
        </NuxtLink>
      </li>
    </ol>
  </nav>
</template>
