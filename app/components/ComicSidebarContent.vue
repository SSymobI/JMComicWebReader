<script setup lang="ts">
import type { AlbumDetail, ApiErrorCode } from '@/types/jm';
import { computed, ref, watch } from 'vue';
import { buildAlbumImageUrl } from '@/lib/jm/urls';
import { useJmStore } from '@/stores/jm';
import ChapterList from './ChapterList.vue';
import InfoSkeleton from './InfoSkeleton.vue';

const props = defineProps<{
  album: AlbumDetail | null;
  loading: boolean;
  errorCode: ApiErrorCode | null;
  activeChapterId?: string | null;
}>();

const emit = defineEmits<{
  retry: [];
  share: [];
}>();

const store = useJmStore();
const coverFailed = ref(false);
const coverHost = computed(() => store.getImageHosts()[0] ?? '');

watch(
  () => [props.album?.id, coverHost.value] as const,
  () => {
    coverFailed.value = false;
  },
);

const authorText = computed(() => props.album?.authors.join(' / ') || '未知作者');
const stats = computed(() => {
  const album = props.album;
  if (!album) {
    return [];
  }
  return [
    { label: '喜欢', value: album.likes },
    { label: '浏览', value: album.views },
    { label: '页数', value: album.pageCount },
    { label: '评论', value: album.commentCount },
  ];
});

function formatCount(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
</script>

<template>
  <InfoSkeleton v-if="loading || (!album && !errorCode)" />
  <div v-else-if="album" class="comic-sidebar__content flex min-w-0 flex-col gap-[18px]">
    <div class="comic-sidebar__cover flex aspect-[2/3] w-[120px] shrink-0 items-center justify-center self-center overflow-hidden rounded-[10px] border border-line bg-subtle-bg text-[13px] text-secondary-text">
      <img
        v-if="!coverFailed && coverHost"
        class="h-full w-full object-cover"
        :src="buildAlbumImageUrl(coverHost, album.id)"
        :alt="`${album.name} 封面`"
        @error="coverFailed = true"
      >
      <span v-else>暂无封面</span>
    </div>

    <div class="comic-sidebar__identity min-w-0">
      <h2 class="comic-sidebar__title m-0 text-xl font-bold leading-[1.4] text-primary-text [overflow-wrap:anywhere]" :title="album.name">
        {{ album.name }}
      </h2>
      <p class="comic-sidebar__jm m-0 mt-1.5 text-sm leading-normal text-secondary-text [overflow-wrap:anywhere]">
        JM{{ album.id }}
      </p>
      <p class="comic-sidebar__author m-0 mt-1.5 text-sm leading-normal text-secondary-text [overflow-wrap:anywhere]">
        {{ authorText }}
      </p>
    </div>

    <div class="comic-sidebar__stats grid grid-cols-4 gap-2">
      <div
        v-for="item in stats"
        :key="item.label"
        class="comic-sidebar__stat flex min-w-0 flex-col items-center gap-[3px] rounded-lg bg-subtle-surface px-1 py-2"
        :aria-label="`${item.label} ${formatCount(item.value)}`"
      >
        <span class="comic-sidebar__stat-label text-xs text-secondary-text">{{ item.label }}</span>
        <strong class="comic-sidebar__stat-value text-[13px] text-primary-text tabular-nums">{{ formatCount(item.value) }}</strong>
      </div>
    </div>

    <div class="comic-sidebar__section min-w-0">
      <h3 class="mb-2 mt-0 text-sm font-bold text-primary-text">
        标签
      </h3>
      <div v-if="album.tags.length" class="comic-sidebar__tags flex flex-wrap gap-1.5">
        <span v-for="tag in album.tags" :key="tag" class="comic-sidebar__tag rounded-full bg-subtle-bg px-2 py-[3px] text-xs text-body-text [overflow-wrap:anywhere]">
          {{ tag }}
        </span>
      </div>
      <p v-else class="comic-sidebar__muted m-0 text-sm text-secondary-text">
        暂无标签
      </p>
    </div>

    <div class="comic-sidebar__section min-w-0">
      <h3 class="mb-2 mt-0 text-sm font-bold text-primary-text">
        简介
      </h3>
      <p class="comic-sidebar__description m-0 whitespace-pre-wrap text-sm leading-[1.7] text-body-text [overflow-wrap:anywhere]">
        {{ album.description || '暂无简介' }}
      </p>
    </div>

    <button
      type="button"
      class="comic-sidebar__share min-h-10 cursor-pointer rounded-[10px] border-0 bg-brand px-4 text-sm font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
      @click="emit('share')"
    >
      生成分享卡片
    </button>

    <div class="comic-sidebar__section min-w-0">
      <h3 class="mb-2 mt-0 text-sm font-bold text-primary-text">
        章节
      </h3>
      <div class="comic-sidebar__chapters min-w-0">
        <ChapterList :chapters="album.chapters" :active-chapter-id="activeChapterId" />
      </div>
    </div>
  </div>
  <div v-else class="comic-sidebar__error flex flex-col items-start gap-2.5 text-sm text-body-text">
    <p v-if="errorCode === 'NOT_FOUND'" class="m-0">
      未找到所属漫画信息
    </p>
    <template v-else>
      <p class="m-0">
        漫画信息加载失败
      </p>
      <button
        type="button"
        class="comic-sidebar__retry min-h-10 cursor-pointer rounded-[10px] border-0 bg-brand px-4 text-sm font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
        @click="emit('retry')"
      >
        重试
      </button>
    </template>
  </div>
</template>
