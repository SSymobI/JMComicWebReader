<script setup lang="ts">
import { NModal } from 'naive-ui';

defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{
  'update:show': [value: boolean];
  'confirm': [];
}>();

function handleUpdateShow(value: boolean): void {
  emit('update:show', value);
}

function handleCancel(): void {
  emit('update:show', false);
}

function handleConfirm(): void {
  emit('confirm');
  emit('update:show', false);
}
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
    <div class="confirm-dialog w-[min(92vw,420px)] rounded-[14px] bg-surface p-6 shadow-[0_18px_48px_rgba(17,24,39,0.22)]">
      <h2 class="confirm-dialog__title mb-2.5 text-lg font-bold text-primary-text">
        清空浏览记录
      </h2>
      <p class="confirm-dialog__text text-sm leading-[1.6] text-secondary-text">
        确定清空全部本地历史记录吗？此操作不可撤销。
      </p>
      <div class="confirm-dialog__actions mt-[22px] flex justify-end gap-2.5">
        <button type="button" class="confirm-dialog__button min-h-10 cursor-pointer rounded-[10px] border border-line bg-surface px-[18px] text-sm font-semibold text-primary-text" @click="handleCancel">
          取消
        </button>
        <button type="button" class="confirm-dialog__button confirm-dialog__button--danger min-h-10 cursor-pointer rounded-[10px] border border-brand bg-brand px-[18px] text-sm font-semibold text-white hover:bg-brand-hover" @click="handleConfirm">
          清空
        </button>
      </div>
    </div>
  </NModal>
</template>
