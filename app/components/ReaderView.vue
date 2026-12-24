<script setup lang="ts">
import type { CachedChapter } from '@/types/jm';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ReaderPage from '@/components/ReaderPage.vue';
import { useJmStore } from '@/stores/jm';

const props = defineProps<{
  chapter: CachedChapter;
  albumId: string;
  photoId: string;
}>();

const jmStore = useJmStore();
const hosts = computed(() => jmStore.getImageHosts());
const enabledCount = ref(Math.min(10, props.chapter.images.length));
const total = computed(() => props.chapter.images.length);
const visibleImages = computed(() => props.chapter.images.slice(0, enabledCount.value));
const allEnabled = computed(() => enabledCount.value >= total.value);
const sentinel = ref<HTMLElement | null>(null);

let observer: IntersectionObserver | null = null;

function initialCount(length: number): number {
  return Math.min(10, Math.max(0, length));
}

function observeSentinel(): void {
  if (!observer || !sentinel.value) {
    return;
  }
  observer.disconnect();
  observer.observe(sentinel.value);
}

function enableNextBatch(): void {
  if (enabledCount.value >= total.value) {
    return;
  }
  enabledCount.value = Math.min(enabledCount.value + 10, total.value);
  void nextTick(() => {
    observeSentinel();
  });
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    enabledCount.value = total.value;
    return;
  }
  observer = new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting)) {
      enableNextBatch();
    }
  }, {
    rootMargin: '600px 0px',
  });
  observeSentinel();
});

watch(() => props.chapter, (nextChapter) => {
  enabledCount.value = initialCount(nextChapter.images.length);
  if (observer) {
    void nextTick(() => {
      observeSentinel();
    });
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
});
</script>

<template>
  <section class="reader-view flex min-w-0 flex-col gap-0.5 bg-reader-bg">
    <ReaderPage
      v-for="(filename, index) in visibleImages"
      :key="`${photoId}-${index + 1}`"
      :page-number="index + 1"
      :photo-id="photoId"
      :filename="filename"
      :scramble-id="chapter.scrambleId"
      :hosts="hosts"
    />

    <div
      ref="sentinel"
      class="reader-view__sentinel pointer-events-none h-px w-full"
      aria-hidden="true"
    />

    <slot name="footer" :all-enabled="allEnabled" :total="total" />
  </section>
</template>
