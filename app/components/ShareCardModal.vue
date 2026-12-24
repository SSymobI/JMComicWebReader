<script setup lang="ts">
import type { ShareCardCover } from '@/lib/share/drawShareCard';
import { NModal } from 'naive-ui';
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { drawShareCard } from '@/lib/share/drawShareCard';
import {
  canShareFile,
  downloadCanvasPng,
  sharePngFile,
} from '@/lib/share/exportShareCard';

type GenerationStatus = 'idle' | 'generating' | 'ready' | 'error';

interface LoadedCover {
  cover: ShareCardCover | null;
  release: () => void;
}

const props = defineProps<{
  show: boolean;
  albumId: string;
  title: string;
  author: string;
}>();
const emit = defineEmits<{
  'update:show': [value: boolean];
}>();
const COVER_TIMEOUT_MS = 10_000;
const EMPTY_COVER: LoadedCover = {
  cover: null,
  release: () => {},
};

const canvasRef = ref<HTMLCanvasElement | null>(null);
const status = ref<GenerationStatus>('idle');
const exportError = ref('');
const shareError = ref('');
const canShare = ref(false);

let generationToken = 0;
let activeAbort: AbortController | null = null;
let pendingRelease: (() => void) | null = null;

function createRelease(action: () => void): () => void {
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    action();
  };
}

function releasePendingCover(): void {
  const release = pendingRelease;
  pendingRelease = null;
  release?.();
}

function stopGeneration(): void {
  generationToken += 1;
  activeAbort?.abort();
  activeAbort = null;
  releasePendingCover();
}

function waitForFonts(): Promise<unknown> {
  const fonts = typeof document === 'undefined'
    ? undefined
    : document.fonts;
  const ready = fonts?.ready;
  if (!ready || typeof ready.then !== 'function') {
    return Promise.resolve();
  }
  return Promise.resolve(ready).catch(() => undefined);
}

async function fetchCoverBlob(
  albumId: string,
  signal: AbortSignal,
): Promise<Blob | null> {
  if (signal.aborted) {
    return null;
  }
  let handleAbort: (() => void) | null = null;
  const aborted = new Promise<null>((resolve) => {
    handleAbort = () => resolve(null);
    signal.addEventListener('abort', handleAbort, { once: true });
  });
  const request = (async (): Promise<Blob | null> => {
    try {
      const response = await fetch(`/api/cover/${albumId}`, {
        credentials: 'omit',
        signal,
      });
      if (signal.aborted || !response.ok) {
        return null;
      }
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      if (!contentType.startsWith('image/')) {
        return null;
      }
      return await response.blob();
    }
    catch {
      return null;
    }
  })();
  try {
    return await Promise.race([request, aborted]);
  }
  finally {
    if (handleAbort) {
      signal.removeEventListener('abort', handleAbort);
    }
  }
}

function loadImageCover(
  blob: Blob,
  signal: AbortSignal,
): Promise<LoadedCover> {
  if (
    signal.aborted
    || typeof Image !== 'function'
    || typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve(EMPTY_COVER);
  }
  const objectUrl = URL.createObjectURL(blob);
  const releaseUrl = createRelease(() => {
    URL.revokeObjectURL(objectUrl);
  });
  const image = new Image();
  return new Promise((resolve) => {
    let settled = false;
    function cleanup(): void {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', handleAbort);
    }
    function finish(result: LoadedCover): void {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(result);
    }
    function handleAbort(): void {
      releaseUrl();
      finish(EMPTY_COVER);
    }
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (width > 0 && height > 0) {
        finish({
          cover: { source: image, width, height },
          release: releaseUrl,
        });
        return;
      }
      releaseUrl();
      finish(EMPTY_COVER);
    };
    image.onerror = () => {
      releaseUrl();
      finish(EMPTY_COVER);
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    image.src = objectUrl;
  });
}

async function loadCover(signal: AbortSignal): Promise<LoadedCover> {
  const blob = await fetchCoverBlob(props.albumId, signal);
  if (!blob || signal.aborted) {
    return EMPTY_COVER;
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (signal.aborted) {
        if (typeof bitmap.close === 'function') {
          bitmap.close();
        }
        return EMPTY_COVER;
      }
      if (bitmap.width > 0 && bitmap.height > 0) {
        const release = createRelease(() => {
          if (typeof bitmap.close === 'function') {
            bitmap.close();
          }
        });
        return {
          cover: { source: bitmap, width: bitmap.width, height: bitmap.height },
          release,
        };
      }
      if (typeof bitmap.close === 'function') {
        bitmap.close();
      }
    }
    catch {
      if (signal.aborted) {
        return EMPTY_COVER;
      }
    }
  }
  return loadImageCover(blob, signal);
}

function detectCanShare(): boolean {
  try {
    if (typeof File !== 'function' || typeof navigator === 'undefined') {
      return false;
    }
    const file = new File([], `JM${props.albumId}-share.png`, { type: 'image/png' });
    return canShareFile(navigator, file);
  }
  catch {
    return false;
  }
}

function clearMessages(): void {
  exportError.value = '';
  shareError.value = '';
}

function handleHidden(): void {
  stopGeneration();
  status.value = 'idle';
  clearMessages();
}

async function generate(): Promise<void> {
  stopGeneration();
  const token = generationToken;
  status.value = 'generating';
  clearMessages();
  canShare.value = detectCanShare();

  const controller = new AbortController();
  activeAbort = controller;
  const timer = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS);
  let resource: LoadedCover | null = null;
  try {
    const [, loaded] = await Promise.all([
      waitForFonts(),
      loadCover(controller.signal),
    ]);
    resource = loaded;
    if (token !== generationToken) {
      return;
    }
    pendingRelease = resource.release;
    await nextTick();
    if (token !== generationToken) {
      return;
    }
    const canvas = canvasRef.value;
    if (!canvas) {
      throw new Error('CANVAS_UNAVAILABLE');
    }
    drawShareCard(canvas, {
      title: props.title,
      author: props.author,
      albumId: props.albumId,
      cover: resource.cover,
    });
    if (token === generationToken) {
      status.value = 'ready';
    }
  }
  catch {
    if (token === generationToken) {
      status.value = 'error';
    }
  }
  finally {
    clearTimeout(timer);
    if (activeAbort === controller) {
      activeAbort = null;
    }
    if (resource) {
      if (pendingRelease === resource.release) {
        pendingRelease = null;
      }
      resource.release();
    }
  }
}

async function handleDownload(): Promise<void> {
  clearMessages();
  const canvas = canvasRef.value;
  if (!canvas) {
    exportError.value = '导出失败，请重试';
    return;
  }
  try {
    await downloadCanvasPng(canvas, `JM${props.albumId}-share.png`);
  }
  catch {
    exportError.value = '导出失败，请重试';
  }
}

async function handleShare(): Promise<void> {
  clearMessages();
  const canvas = canvasRef.value;
  if (!canvas) {
    shareError.value = '分享失败，可尝试下载 PNG';
    return;
  }
  try {
    const result = await sharePngFile(
      navigator,
      canvas,
      `JM${props.albumId}-share.png`,
      `JM${props.albumId} 分享卡片`,
    );
    if (result === 'failed') {
      shareError.value = '分享失败，可尝试下载 PNG';
    }
  }
  catch {
    shareError.value = '分享失败，可尝试下载 PNG';
  }
}

function handleRetry(): void {
  void generate();
}

function handleUpdateShow(value: boolean): void {
  emit('update:show', value);
}

function handleClose(): void {
  emit('update:show', false);
}

watch(
  () => props.show,
  (show) => {
    if (show) {
      void generate();
    }
    else {
      handleHidden();
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  stopGeneration();
});
</script>

<template>
  <NModal
    :show="show"
    :mask-closable="true"
    :close-on-esc="true"
    :auto-focus="true"
    :trap-focus="true"
    @update:show="handleUpdateShow"
  >
    <section class="share-card-modal relative max-h-[90vh] w-[min(92vw,420px)] overflow-y-auto rounded-[14px] bg-surface p-6 shadow-[0_18px_48px_rgba(17,24,39,0.22)]" aria-labelledby="share-card-modal-title">
      <header class="share-card-modal__header mb-4 flex items-center gap-3 pr-9">
        <h2 id="share-card-modal-title" class="share-card-modal__title m-0 text-lg font-bold text-primary-text">
          生成分享卡片
        </h2>
        <button
          type="button"
          class="share-card-modal__close absolute right-3 top-3 inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-surface p-0 text-[22px] leading-none text-[#374151]"
          aria-label="关闭"
          @click="handleClose"
        >
          ×
        </button>
      </header>

      <div class="share-card-modal__body flex flex-col items-center gap-4">
        <p v-if="status === 'generating'" class="share-card-modal__status m-0 py-8 text-center text-sm text-secondary-text" aria-live="polite">
          正在生成卡片…
        </p>

        <div v-else-if="status === 'error'" class="share-card-modal__failure flex flex-col items-center gap-3 py-6">
          <p class="share-card-modal__failure-text m-0 text-sm text-[#374151]">
            卡片生成失败
          </p>
          <button
            type="button"
            class="share-card-modal__retry min-h-10 cursor-pointer rounded-[10px] border-0 bg-brand px-[18px] text-sm font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
            @click="handleRetry"
          >
            重试
          </button>
        </div>

        <canvas
          v-if="status === 'generating' || status === 'ready'"
          v-show="status === 'ready'"
          ref="canvasRef"
          :hidden="status !== 'ready'"
          class="share-card-modal__preview mx-auto block h-auto max-h-[62vh] w-full max-w-[360px] object-contain [&[hidden]]:hidden"
          width="1080"
          height="1800"
        />

        <div v-if="status === 'ready'" class="share-card-modal__actions flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            class="share-card-modal__action min-h-10 cursor-pointer rounded-[10px] border-0 bg-brand px-[18px] text-sm font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
            @click="handleDownload"
          >
            下载 PNG
          </button>
          <button
            v-if="canShare"
            type="button"
            class="share-card-modal__action min-h-10 cursor-pointer rounded-[10px] border border-line bg-surface px-[18px] text-sm font-semibold text-primary-text transition-colors duration-150 ease-linear hover:bg-subtle-surface"
            @click="handleShare"
          >
            分享
          </button>
        </div>

        <p v-if="status === 'ready' && exportError" class="share-card-modal__message m-0 text-center text-sm text-[#B91C1C]" role="alert">
          {{ exportError }}
        </p>
        <p v-if="status === 'ready' && shareError" class="share-card-modal__message m-0 text-center text-sm text-[#B91C1C]" role="alert">
          {{ shareError }}
        </p>
      </div>
    </section>
  </NModal>
</template>
