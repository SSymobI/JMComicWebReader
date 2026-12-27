<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import ComicShell from '@/components/ComicShell.vue';
import ErrorState from '@/components/ErrorState.vue';
import InfoSkeleton from '@/components/InfoSkeleton.vue';
import ReaderBottomNav from '@/components/ReaderBottomNav.vue';
import ReaderToolbar from '@/components/ReaderToolbar.vue';
import ReaderView from '@/components/ReaderView.vue';
import ShareCardModal from '@/components/ShareCardModal.vue';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { useReaderPage } from '@/composables/useReaderPage';

const route = useRoute();
const photoId = computed(() => (
  typeof route.params.photoId === 'string'
    ? route.params.photoId
    : ''
));
const {
  status,
  chapter,
  album,
  sidebarAlbum,
  readerChapters,
  albumStatus,
  sidebarErrorCode,
  retryChapter,
  retryAlbum,
} = useReaderPage(photoId);

const drawerOpen = ref(false);
const sidebarCollapsed = ref(false);
const shareOpen = ref(false);
const currentPage = ref(1);
const firstPageVisible = ref(true);
const isMobileViewport = useMediaQuery('(max-width: 1023px)');
const totalPages = computed(() => chapter.value?.images.length ?? 0);
const headerCollapsed = computed(() => (
  status.value === 'ready'
  && isMobileViewport.value
  && !firstPageVisible.value
));

const ComicSidebar = defineAsyncComponent({
  loader: () => import('@/components/ComicSidebar.vue'),
  loadingComponent: InfoSkeleton,
  delay: 0,
});

function setDrawerOpen(value: boolean): void {
  drawerOpen.value = value;
}

function openShare(): void {
  shareOpen.value = true;
}

watch(photoId, () => {
  currentPage.value = 1;
  firstPageVisible.value = true;
  void nextTick(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0 });
    }
    const main = typeof document === 'undefined'
      ? null
      : document.getElementById('main-content');
    if (main && typeof main.scrollTo === 'function') {
      main.scrollTo({ top: 0 });
    }
  });
});
</script>

<template>
  <ComicShell
    v-model:drawer-open="drawerOpen"
    :sidebar-collapsed="sidebarCollapsed"
    :header-collapsed="headerCollapsed"
  >
    <section
      v-if="status === 'loading'"
      class="read-loading flex min-h-full flex-1 flex-col items-center justify-center gap-4 rounded-xl bg-reader-bg p-6 text-sm text-reader-text"
      aria-busy="true"
    >
      <div
        class="read-loading__placeholder reader-skeleton-gradient aspect-[3/4] w-full max-w-[420px] animate-loading-pulse rounded-lg motion-reduce:animate-none"
        aria-hidden="true"
      />
      <p class="m-0">
        正在加载章节…
      </p>
    </section>

    <div v-else-if="status === 'ready' && chapter" class="read-ready min-w-0 overflow-clip rounded-xl bg-reader-bg">
      <ReaderToolbar
        :album-id="chapter.albumId"
        :photo-id="photoId"
        :chapter-name="chapter.name"
        :chapters="readerChapters"
        :info-open="drawerOpen"
        :current-page="currentPage"
        :total-pages="totalPages"
        @open-info="drawerOpen = true"
      />
      <ReaderView
        :chapter="chapter"
        :album-id="chapter.albumId"
        :photo-id="photoId"
        @update:current-page="currentPage = $event"
        @update:first-page-visible="firstPageVisible = $event"
      >
        <template #footer="{ allEnabled }">
          <ReaderBottomNav
            v-if="allEnabled"
            :chapters="readerChapters"
            :current-id="photoId"
          />
        </template>
      </ReaderView>
    </div>

    <ErrorState
      v-else-if="status === 'not_found'"
      title="未找到该章节"
      description="请检查链接或返回首页重试"
    >
      <NuxtLink to="/">
        返回首页
      </NuxtLink>
    </ErrorState>

    <ErrorState
      v-else-if="status === 'unavailable'"
      title="章节加载失败，接口暂不可用"
      description="请稍后重试"
    >
      <button type="button" @click="retryChapter">
        重试
      </button>
      <NuxtLink
        v-if="album"
        :to="`/album/${album.id}?chapter=${photoId}`"
      >
        返回详情
      </NuxtLink>
      <NuxtLink v-else to="/">
        返回首页
      </NuxtLink>
    </ErrorState>

    <ErrorState
      v-else-if="status === 'structure_error'"
      title="章节数据异常，请稍后重试"
    >
      <button type="button" @click="retryChapter">
        重试
      </button>
      <NuxtLink
        v-if="album"
        :to="`/album/${album.id}?chapter=${photoId}`"
      >
        返回详情
      </NuxtLink>
      <NuxtLink v-else to="/">
        返回首页
      </NuxtLink>
    </ErrorState>

    <ErrorState
      v-else-if="status === 'chapter_empty'"
      title="本章节暂无可用图片"
      description="可尝试重试或返回详情"
    >
      <button type="button" @click="retryChapter">
        重试
      </button>
      <NuxtLink
        v-if="album"
        :to="`/album/${album.id}?chapter=${photoId}`"
      >
        返回详情
      </NuxtLink>
      <NuxtLink v-else to="/">
        返回首页
      </NuxtLink>
    </ErrorState>

    <template #sidebar>
      <component
        :is="ComicSidebar"
        :album="sidebarAlbum"
        :loading="albumStatus === 'loading'"
        :error-code="sidebarErrorCode"
        :active-chapter-id="photoId"
        :drawer-open="drawerOpen"
        :collapsed="sidebarCollapsed"
        @update:drawer-open="setDrawerOpen"
        @update:collapsed="sidebarCollapsed = $event"
        @retry="retryAlbum"
        @share="openShare"
      />
    </template>
    <ShareCardModal
      v-if="sidebarAlbum"
      v-model:show="shareOpen"
      :album-id="sidebarAlbum.id"
      :title="sidebarAlbum.name"
      :author="sidebarAlbum.authors.join(' / ')"
    />
  </ComicShell>
</template>
