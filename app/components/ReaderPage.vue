<script setup lang="ts">
import type { LoadedImagePage } from '@/lib/image/loadImagePage';
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { loadImagePage } from '@/lib/image/loadImagePage';

const props = defineProps<{
  pageNumber: number;
  photoId: string;
  filename: string;
  scrambleId: number;
  hosts: string[];
}>();

const root = ref<HTMLElement | null>(null);
const canvasHost = ref<HTMLElement | null>(null);
const state = ref<'idle' | 'loading' | 'loaded' | 'error'>('idle');
const hostStart = ref(0);
const result = shallowRef<LoadedImagePage | null>(null);

let observer: IntersectionObserver | null = null;
let controller: AbortController | null = null;
let requestId = 0;

function isAbortError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'name' in error
    && (error as { name?: unknown }).name === 'AbortError';
}

function disposeLoaded(loaded: LoadedImagePage | null): void {
  if (!loaded) {
    return;
  }
  if (loaded.canvas?.parentNode) {
    loaded.canvas.parentNode.removeChild(loaded.canvas);
  }
  try {
    loaded.dispose();
  }
  catch {
    // Result cleanup is best-effort.
  }
}

function startLoad(): void {
  const currentRequest = ++requestId;
  controller?.abort();
  const currentController = new AbortController();
  controller = currentController;
  state.value = 'loading';

  void loadImagePage({
    photoId: props.photoId,
    filename: props.filename,
    scrambleId: props.scrambleId,
    hosts: props.hosts,
    hostStart: hostStart.value,
    signal: currentController.signal,
  }).then(async (loaded) => {
    if (currentRequest !== requestId || currentController.signal.aborted) {
      disposeLoaded(loaded);
      return;
    }
    result.value = loaded;
    state.value = 'loaded';

    if (loaded.kind === 'canvas') {
      await nextTick();
      if (
        currentRequest !== requestId
        || currentController.signal.aborted
        || result.value !== loaded
      ) {
        return;
      }
      const host = canvasHost.value;
      const canvas = loaded.canvas;
      if (!host || !canvas) {
        return;
      }
      host.appendChild(canvas);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `第 ${props.pageNumber} 页`);
      canvas.style.width = '100%';
      canvas.style.height = 'auto';
      canvas.style.display = 'block';
    }
  }).catch((caught) => {
    if (
      currentRequest !== requestId
      || currentController.signal.aborted
      || isAbortError(caught)
    ) {
      return;
    }
    result.value = null;
    state.value = 'error';
  });
}

function retry(): void {
  disposeLoaded(result.value);
  result.value = null;
  hostStart.value = props.hosts.length
    ? (hostStart.value + 3) % props.hosts.length
    : 0;
  startLoad();
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    startLoad();
    return;
  }
  observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) {
      return;
    }
    observer?.disconnect();
    startLoad();
  }, {
    rootMargin: '800px 0px',
  });
  if (root.value) {
    observer.observe(root.value);
  }
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  controller?.abort();
  controller = null;
  requestId += 1;
  disposeLoaded(result.value);
  result.value = null;
});
</script>

<template>
  <div ref="root" class="reader-page w-full min-w-0 bg-reader-bg" :data-page-number="pageNumber">
    <template v-if="state === 'loaded' && result">
      <img
        v-if="result.kind === 'image'"
        class="reader-page__image block h-auto w-full"
        :src="result.src"
        :alt="`第 ${pageNumber} 页`"
        loading="lazy"
      >
      <div
        v-else
        ref="canvasHost"
        class="reader-canvas-host block w-full [&_canvas]:block [&_canvas]:h-auto [&_canvas]:w-full"
      />
    </template>

    <div
      v-else-if="state === 'error'"
      class="reader-page__placeholder reader-page__error flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 bg-reader-placeholder p-6 text-center text-base text-reader-text"
      role="alert"
    >
      <p class="reader-page__message m-0">
        第 {{ pageNumber }} 页加载失败
      </p>
      <button
        type="button"
        class="reader-page__retry min-h-10 min-w-[88px] cursor-pointer rounded-md border border-reader-text bg-reader-text px-[18px] py-2 text-sm font-semibold text-reader-inverse-text"
        @click="retry"
      >
        重试
      </button>
    </div>

    <div v-else class="reader-page__placeholder flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 bg-reader-placeholder p-6 text-center text-base text-reader-text">
      <span>第 {{ pageNumber }} 页</span>
    </div>
  </div>
</template>
