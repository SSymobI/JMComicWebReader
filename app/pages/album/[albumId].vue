<script setup lang="ts">
import type { ApiErrorCode } from '@/types/jm';
import { computed, defineAsyncComponent, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ComicCover from '@/components/ComicCover.vue';
import ComicShell from '@/components/ComicShell.vue';
import ErrorState from '@/components/ErrorState.vue';
import InfoSkeleton from '@/components/InfoSkeleton.vue';
import ShareCardModal from '@/components/ShareCardModal.vue';
import { useAlbumPage } from '@/composables/useAlbumPage';
import { useJmStore } from '@/stores/jm';

const route = useRoute();
const router = useRouter();
const store = useJmStore();

const albumId = computed(() => (
  typeof route.params.albumId === 'string'
    ? route.params.albumId
    : ''
));
const chapterQuery = computed(() => (
  typeof route.query.chapter === 'string'
    ? route.query.chapter
    : undefined
));
const { status, album, highlightChapterId, reload } = useAlbumPage(albumId, chapterQuery);

const drawerOpen = ref(false);
const sidebarCollapsed = ref(false);
const shareOpen = ref(false);
const coverHost = computed(() => store.getImageHosts()[0] ?? '');
const sidebarErrorCode = computed<ApiErrorCode | null>(() => {
  if (status.value === 'not_found') {
    return 'NOT_FOUND';
  }
  if (status.value === 'unavailable') {
    return 'UNAVAILABLE';
  }
  if (status.value === 'structure_error') {
    return 'STRUCTURE_ERROR';
  }
  return null;
});

const ComicSidebar = defineAsyncComponent({
  loader: () => import('@/components/ComicSidebar.vue'),
  loadingComponent: InfoSkeleton,
  delay: 0,
});

function startReading(): void {
  const firstChapter = album.value?.chapters[0];
  if (firstChapter) {
    void router.push(`/read/${firstChapter.id}`);
  }
}

function setDrawerOpen(value: boolean): void {
  drawerOpen.value = value;
}
</script>

<template>
  <ComicShell v-model:drawer-open="drawerOpen" :sidebar-collapsed="sidebarCollapsed">
    <section
      v-if="status === 'loading'"
      class="album-loading flex min-h-full flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-sm text-secondary-text"
      aria-busy="true"
    >
      <div
        class="album-loading__placeholder aspect-[2/3] w-full max-w-[420px] animate-loading-pulse rounded-xl bg-[linear-gradient(110deg,#E5E7EB_20%,#F3F4F6_40%,#E5E7EB_60%)] bg-[length:200%_100%] motion-reduce:animate-none"
        aria-hidden="true"
      />
      <p class="m-0">
        正在加载漫画信息…
      </p>
    </section>

    <section
      v-else-if="status === 'ready' && album"
      class="album-cover-state flex min-h-full flex-1 flex-col items-center justify-center gap-4 px-4 py-6"
    >
      <div
        class="flex w-full flex-col items-center gap-4 transition-[max-width] duration-300 ease-out motion-reduce:transition-none"
        :class="sidebarCollapsed ? 'max-w-[500px]' : 'max-w-[420px]'"
      >
        <ComicCover :album="album" :host="coverHost" />
        <button
          type="button"
          class="album-start inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[10px] border-0 bg-brand px-[22px] text-[15px] font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
          @click="startReading"
        >
          开始阅读
        </button>
      </div>
      <button
        type="button"
        class="album-info-button inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-line bg-surface px-[22px] text-[15px] font-semibold text-primary-text lg:hidden"
        aria-controls="comic-sidebar"
        :aria-expanded="drawerOpen"
        @click="drawerOpen = true"
      >
        漫画信息
      </button>
    </section>

    <ErrorState
      v-else-if="status === 'not_found'"
      title="未找到该 JM 号"
      description="请检查输入后重试"
    >
      <NuxtLink to="/">
        返回首页
      </NuxtLink>
    </ErrorState>

    <ErrorState
      v-else-if="status === 'unavailable'"
      title="接口暂不可用，请稍后重试"
    >
      <button type="button" @click="reload">
        重试
      </button>
    </ErrorState>

    <ErrorState
      v-else-if="status === 'structure_error'"
      title="接口数据异常，请稍后重试"
    >
      <button type="button" @click="reload">
        重试
      </button>
    </ErrorState>

    <template #sidebar>
      <component
        :is="ComicSidebar"
        :album="album"
        :loading="status === 'loading'"
        :error-code="sidebarErrorCode"
        :active-chapter-id="highlightChapterId"
        :drawer-open="drawerOpen"
        :collapsed="sidebarCollapsed"
        @update:drawer-open="setDrawerOpen"
        @update:collapsed="sidebarCollapsed = $event"
        @retry="reload"
        @share="shareOpen = true"
      />
    </template>
    <ShareCardModal
      v-if="album"
      v-model:show="shareOpen"
      :album-id="album.id"
      :title="album.name"
      :author="album.authors.join(' / ')"
    />
  </ComicShell>
</template>
