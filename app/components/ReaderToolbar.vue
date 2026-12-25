<script setup lang="ts">
import type { Chapter } from '@/types/jm';
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { buildChapterNav } from '@/lib/reader/chapterNav';

const props = withDefaults(defineProps<{
  albumId: string;
  photoId: string;
  chapterName: string;
  chapters: Chapter[];
  infoOpen?: boolean;
  currentPage?: number;
  totalPages?: number;
}>(), {
  infoOpen: false,
  currentPage: 1,
  totalPages: 0,
});

const emit = defineEmits<{
  openInfo: [];
}>();

const router = useRouter();
const nav = computed(() => buildChapterNav(props.chapters, props.photoId));
const pageTotal = computed(() => (
  Number.isFinite(props.totalPages)
    ? Math.max(0, Math.trunc(props.totalPages))
    : 0
));
const pageCurrent = computed(() => (
  pageTotal.value > 0
    ? Math.min(
        Math.max(1, Number.isFinite(props.currentPage)
          ? Math.trunc(props.currentPage)
          : 1),
        pageTotal.value,
      )
    : 0
));

function goPrevious(): void {
  if (nav.value.prev) {
    void router.push(`/read/${nav.value.prev.id}`);
  }
}

function goNext(): void {
  if (nav.value.next) {
    void router.push(`/read/${nav.value.next.id}`);
  }
}

function changeChapter(event: Event): void {
  const value = (event.target as HTMLSelectElement | null)?.value;
  if (value) {
    void router.push(`/read/${value}`);
  }
}
</script>

<template>
  <header class="reader-toolbar sticky top-0 z-30 flex w-full max-w-full min-w-0 flex-wrap items-center gap-2 overflow-x-clip border-b border-reader-divider bg-reader-toolbar px-3 py-2 text-reader-text lg:gap-3 lg:px-5 lg:py-2.5" role="toolbar" aria-label="阅读器工具栏">
    <NuxtLink
      class="reader-toolbar__back inline-flex min-h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-reader-border bg-reader-control px-2.5 py-1.5 text-[13px] leading-[1.2] text-reader-text no-underline"
      :to="`/album/${albumId}?chapter=${photoId}`"
    >
      返回封面
    </NuxtLink>

    <span
      class="reader-toolbar__title min-w-0 flex-[1_1_140px] truncate text-sm font-semibold"
      :title="chapterName"
    >
      {{ chapterName }}
    </span>

    <div
      v-if="pageTotal > 0"
      class="reader-toolbar__counter-slot order-5 flex shrink-0 basis-full justify-end lg:contents"
    >
      <span
        class="reader-toolbar__counter inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-md border border-reader-border bg-reader-control px-2.5 py-1.5 text-[13px] leading-[1.2] text-reader-text tabular-nums"
        :aria-label="`第 ${pageCurrent} 页，共 ${pageTotal} 页`"
        :title="`第 ${pageCurrent} 页，共 ${pageTotal} 页`"
      >
        第 {{ pageCurrent }} / {{ pageTotal }} 页
      </span>
    </div>

    <div v-if="nav.hasMultiple" class="reader-toolbar__nav order-4 flex min-w-0 flex-[1_1_100%] flex-wrap items-center gap-2 lg:order-none lg:flex-[0_1_auto]">
      <button
        type="button"
        class="reader-toolbar__button inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-reader-border bg-reader-control px-2.5 py-1.5 text-[13px] leading-[1.2] text-reader-text disabled:cursor-not-allowed disabled:text-secondary-text disabled:opacity-65"
        :disabled="!nav.prev"
        @click="goPrevious"
      >
        上一话
      </button>
      <select
        class="reader-toolbar__select min-h-9 min-w-0 max-w-full flex-[1_1_120px] rounded-md border border-reader-border bg-reader-control px-2 py-1.5 text-[13px] text-reader-text"
        aria-label="选择章节"
        :value="photoId"
        @change="changeChapter"
      >
        <option
          v-for="chapter in chapters"
          :key="chapter.id"
          :value="chapter.id"
        >
          {{ chapter.name }}
        </option>
      </select>
      <button
        type="button"
        class="reader-toolbar__button inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-reader-border bg-reader-control px-2.5 py-1.5 text-[13px] leading-[1.2] text-reader-text disabled:cursor-not-allowed disabled:text-secondary-text disabled:opacity-65"
        :disabled="!nav.next"
        @click="goNext"
      >
        下一话
      </button>
    </div>

    <button
      type="button"
      class="reader-toolbar__info order-3 ml-auto inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-reader-border bg-reader-control px-2.5 py-1.5 text-[13px] leading-[1.2] text-reader-text lg:hidden"
      :aria-expanded="infoOpen ? 'true' : 'false'"
      aria-controls="comic-sidebar"
      @click="emit('openInfo')"
    >
      漫画信息
    </button>
  </header>
</template>
