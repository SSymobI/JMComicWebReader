<script setup lang="ts">
import type { AlbumDetail } from '@/types/jm';
import { ref, watch } from 'vue';
import { buildAlbumImageUrl } from '@/lib/jm/urls';

const props = defineProps<{
  album: AlbumDetail;
  host: string;
}>();

const failed = ref(false);

watch(() => [props.album.id, props.host], () => {
  failed.value = false;
});
</script>

<template>
  <div class="comic-cover flex aspect-[2/3] w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-subtle-bg shadow-[0_8px_24px_rgba(17,24,39,0.08)]">
    <img
      v-if="!failed && host"
      :src="buildAlbumImageUrl(host, album.id)"
      :alt="`${album.name} 封面`"
      class="h-full w-full object-cover"
      @error="failed = true"
    >
    <span v-else class="comic-cover__placeholder text-sm text-secondary-text">暂无封面</span>
  </div>
</template>
