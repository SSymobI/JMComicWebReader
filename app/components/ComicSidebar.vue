<script setup lang="ts">
import type { AlbumDetail, ApiErrorCode } from '@/types/jm';
import { NDrawer } from 'naive-ui';
import { ref, watch } from 'vue';
import ComicSidebarContent from './ComicSidebarContent.vue';

const props = withDefaults(defineProps<{
  album: AlbumDetail | null;
  loading: boolean;
  errorCode: ApiErrorCode | null;
  activeChapterId?: string | null;
  drawerOpen?: boolean;
  collapsed?: boolean;
}>(), {
  activeChapterId: null,
  drawerOpen: false,
  collapsed: false,
});

const emit = defineEmits<{
  'update:drawerOpen': [value: boolean];
  'update:collapsed': [value: boolean];
  'retry': [];
  'share': [];
}>();

const isCollapsed = ref(props.collapsed);
const drawerWidth = 'min(90vw, 360px)';

watch(
  () => props.collapsed,
  (value) => {
    isCollapsed.value = value;
  },
);

function toggleCollapsed(): void {
  isCollapsed.value = !isCollapsed.value;
  emit('update:collapsed', isCollapsed.value);
}

function handleDrawerUpdate(value: boolean): void {
  emit('update:drawerOpen', value);
}

function closeDrawer(): void {
  emit('update:drawerOpen', false);
}
</script>

<template>
  <div class="comic-sidebar relative h-full min-w-0">
    <div
      class="comic-sidebar__desktop hidden h-full w-[360px] lg:block"
      :class="{ 'comic-sidebar__desktop--collapsed': isCollapsed }"
    >
      <button
        type="button"
        class="comic-sidebar__toggle"
        :class="isCollapsed
          ? 'fixed right-0 top-1/2 z-50 inline-flex h-12 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-l-full border border-r-0 border-line bg-surface p-0 text-xl leading-none text-secondary-text'
          : 'absolute left-0 top-1/2 z-10 inline-flex h-12 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-line bg-surface p-0 text-xl leading-none text-secondary-text'"
        :aria-label="isCollapsed ? '展开漫画信息' : '收起漫画信息'"
        :aria-expanded="!isCollapsed"
        @click="toggleCollapsed"
      >
        <span aria-hidden="true">{{ isCollapsed ? '›' : '‹' }}</span>
      </button>
      <div v-show="!isCollapsed" class="comic-sidebar__panel h-full w-full overflow-y-auto bg-surface p-5">
        <ComicSidebarContent
          :album="album"
          :loading="loading"
          :error-code="errorCode"
          :active-chapter-id="activeChapterId"
          @retry="emit('retry')"
          @share="emit('share')"
        />
      </div>
    </div>

    <NDrawer
      :show="drawerOpen"
      placement="right"
      :width="drawerWidth"
      display-directive="show"
      :mask-closable="true"
      :close-on-esc="true"
      :auto-focus="true"
      :trap-focus="true"
      :block-scroll="true"
      @update:show="handleDrawerUpdate"
    >
      <div id="comic-sidebar" class="comic-sidebar__drawer-panel relative min-h-full bg-surface px-5 pb-5 pt-14">
        <button
          type="button"
          class="comic-sidebar__close absolute right-3 top-3 z-10 inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-surface p-0 text-[22px] leading-none text-body-text"
          aria-label="关闭漫画信息"
          @click="closeDrawer"
        >
          ×
        </button>
        <ComicSidebarContent
          :album="album"
          :loading="loading"
          :error-code="errorCode"
          :active-chapter-id="activeChapterId"
          @retry="emit('retry')"
          @share="emit('share')"
        />
      </div>
    </NDrawer>
  </div>
</template>
