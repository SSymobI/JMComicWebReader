<script setup lang="ts">
import type { PageBand } from '@/lib/reader/currentPage';
import type { CachedChapter } from '@/types/jm';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ReaderPage from '@/components/ReaderPage.vue';
import { pickCurrentPage } from '@/lib/reader/currentPage';
import { useJmStore } from '@/stores/jm';

const props = defineProps<{
  chapter: CachedChapter;
  albumId: string;
  photoId: string;
}>();

const emit = defineEmits<{
  'update:currentPage': [pageNumber: number];
  'update:firstPageVisible': [visible: boolean];
}>();

const jmStore = useJmStore();
const hosts = computed(() => jmStore.getImageHosts());
const enabledCount = ref(Math.min(10, props.chapter.images.length));
const total = computed(() => props.chapter.images.length);
const visibleImages = computed(() => props.chapter.images.slice(0, enabledCount.value));
const allEnabled = computed(() => enabledCount.value >= total.value);
const sentinel = ref<HTMLElement | null>(null);
const root = ref<HTMLElement | null>(null);
const currentPage = ref(1);
const firstPageVisible = ref(true);

let observer: IntersectionObserver | null = null;
let scrollContainer: HTMLElement | null = null;
let resizeObserver: ResizeObserver | null = null;
let frameId: number | null = null;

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
    scheduleCurrentPageUpdate();
  });
}

function requestFrame(callback: FrameRequestCallback): number {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(callback);
  }
  return globalThis.setTimeout(() => callback(Date.now()), 0) as unknown as number;
}

function cancelFrame(id: number): void {
  if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(id);
    return;
  }
  globalThis.clearTimeout(id);
}

function setCurrentPage(pageNumber: number): void {
  if (pageNumber === currentPage.value) {
    return;
  }
  currentPage.value = pageNumber;
  emit('update:currentPage', pageNumber);
}

function setFirstPageVisible(visible: boolean): void {
  if (visible === firstPageVisible.value) {
    return;
  }
  firstPageVisible.value = visible;
  emit('update:firstPageVisible', visible);
}

function updateCurrentPage(): void {
  if (!root.value || !scrollContainer) {
    return;
  }
  const containerRect = scrollContainer.getBoundingClientRect();
  const toolbarRect = scrollContainer
    .querySelector<HTMLElement>('.reader-toolbar')
    ?.getBoundingClientRect();
  const visibleTop = Math.max(containerRect.top, toolbarRect?.bottom ?? containerRect.top);
  const visibleBottom = containerRect.bottom;
  if (visibleBottom <= visibleTop) {
    return;
  }
  const firstPage = root.value.querySelector<HTMLElement>('.reader-page[data-page-number="1"]');
  if (firstPage) {
    const rect = firstPage.getBoundingClientRect();
    setFirstPageVisible(rect.bottom > visibleTop && rect.top < visibleBottom);
  }
  const referenceY = visibleTop + (visibleBottom - visibleTop) * 0.35;
  const bands: PageBand[] = [];
  for (const node of root.value.querySelectorAll<HTMLElement>('.reader-page[data-page-number]')) {
    const pageNumber = Number(node.dataset.pageNumber);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
      continue;
    }
    const rect = node.getBoundingClientRect();
    if (rect.bottom <= rect.top) {
      continue;
    }
    bands.push({ pageNumber, top: rect.top, bottom: rect.bottom });
  }
  const nextPage = pickCurrentPage(bands, referenceY);
  if (nextPage !== null) {
    setCurrentPage(nextPage);
  }
}

function scheduleCurrentPageUpdate(): void {
  if (frameId !== null) {
    return;
  }
  frameId = requestFrame(() => {
    frameId = null;
    updateCurrentPage();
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

onMounted(() => {
  scrollContainer = root.value?.closest<HTMLElement>('main') ?? null;
  scrollContainer?.addEventListener('scroll', scheduleCurrentPageUpdate, { passive: true });
  window.addEventListener('resize', scheduleCurrentPageUpdate, { passive: true });
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    resizeObserver = new ResizeObserver(scheduleCurrentPageUpdate);
    resizeObserver.observe(root.value);
  }
  void nextTick(scheduleCurrentPageUpdate);
});

watch(() => props.chapter, (nextChapter) => {
  enabledCount.value = initialCount(nextChapter.images.length);
  setCurrentPage(1);
  setFirstPageVisible(true);
  if (observer) {
    void nextTick(() => {
      observeSentinel();
      scheduleCurrentPageUpdate();
    });
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  scrollContainer?.removeEventListener('scroll', scheduleCurrentPageUpdate);
  scrollContainer = null;
  window.removeEventListener('resize', scheduleCurrentPageUpdate);
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (frameId !== null) {
    cancelFrame(frameId);
    frameId = null;
  }
});
</script>

<template>
  <section ref="root" class="reader-view flex min-w-0 flex-col gap-0.5 bg-reader-bg">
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
