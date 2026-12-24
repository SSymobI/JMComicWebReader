<script setup lang="ts">
import type { Chapter } from '@/types/jm';
import { computed } from 'vue';
import { buildChapterNav } from '@/lib/reader/chapterNav';

const props = defineProps<{
  chapters: Chapter[];
  currentId: string;
}>();

const nav = computed(() => buildChapterNav(props.chapters, props.currentId));
</script>

<template>
  <nav
    v-if="nav.hasMultiple"
    class="reader-bottom-nav flex items-center justify-between gap-4 bg-reader-bg px-4 pb-10 pt-6"
    aria-label="章节底部导航"
  >
    <NuxtLink
      v-if="nav.prev"
      class="reader-bottom-nav__link inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-lg border border-reader-border bg-reader-toolbar px-[18px] py-2.5 text-sm font-semibold text-reader-text no-underline"
      :to="`/read/${nav.prev.id}`"
    >
      上一话
    </NuxtLink>
    <button
      v-else
      type="button"
      class="reader-bottom-nav__link inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-lg border border-reader-border bg-reader-toolbar px-[18px] py-2.5 text-sm font-semibold text-reader-text no-underline disabled:cursor-not-allowed disabled:text-secondary-text disabled:opacity-65"
      disabled
    >
      上一话
    </button>

    <NuxtLink
      v-if="nav.next"
      class="reader-bottom-nav__link inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-lg border border-reader-border bg-reader-toolbar px-[18px] py-2.5 text-sm font-semibold text-reader-text no-underline"
      :to="`/read/${nav.next.id}`"
    >
      下一话
    </NuxtLink>
    <button
      v-else
      type="button"
      class="reader-bottom-nav__link inline-flex min-h-11 min-w-24 cursor-pointer items-center justify-center rounded-lg border border-reader-border bg-reader-toolbar px-[18px] py-2.5 text-sm font-semibold text-reader-text no-underline disabled:cursor-not-allowed disabled:text-secondary-text disabled:opacity-65"
      disabled
    >
      下一话
    </button>
  </nav>
</template>
