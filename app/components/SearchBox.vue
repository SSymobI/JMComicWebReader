<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { parseJmInput } from '@/lib/input/parseJmInput';

withDefaults(defineProps<{
  variant?: 'large' | 'compact';
}>(), {
  variant: 'compact',
});

const router = useRouter();
const query = ref('');
const error = ref('');

function clearError(): void {
  error.value = '';
}

async function submit(): Promise<void> {
  const parsed = parseJmInput(query.value);
  if (!parsed.ok) {
    error.value = '请输入有效的 JM 号或本子/章节链接';
    return;
  }
  error.value = '';
  await router.push(`/album/${parsed.id}`);
}
</script>

<template>
  <form
    class="search-box relative w-full min-w-0"
    :class="[`search-box--${variant}`, variant === 'compact' ? 'max-w-[520px]' : '']"
    role="search"
    @submit.prevent="submit"
  >
    <div
      class="search-box__field flex w-full min-w-0 items-center rounded-xl border border-line bg-surface shadow-[0_2px_10px_rgba(17,24,39,0.06)] transition-[border-color,box-shadow] duration-150 ease-linear focus-within:border-brand focus-within:shadow-[0_0_0_3px_rgba(229,72,77,0.15)]"
      :class="variant === 'large' ? 'h-[60px] gap-2.5 pr-2 pl-4' : 'h-10 gap-2 pr-1.5 pl-3'"
    >
      <svg
        class="search-box__icon shrink-0 text-secondary-text"
        :class="variant === 'large' ? 'size-[22px]' : 'size-[18px]'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        v-model="query"
        class="search-box__input min-w-0 flex-1 border-0 bg-transparent text-primary-text outline-none placeholder:text-muted"
        :class="variant === 'large' ? 'text-base' : 'text-sm'"
        type="text"
        inputmode="search"
        autocomplete="off"
        aria-label="搜索 JM 号或链接"
        placeholder="输入 JM 号或本子/章节链接"
        @input="clearError"
      >
      <button
        type="submit"
        class="search-box__submit shrink-0 cursor-pointer rounded-[10px] border-0 bg-brand font-semibold text-white transition-colors duration-150 ease-linear hover:bg-brand-hover"
        :class="variant === 'large' ? 'h-11 px-[22px] text-[15px]' : 'h-[30px] px-3 text-[13px]'"
        aria-label="检索"
      >
        <span class="search-box__submit-text">检索</span>
      </button>
    </div>
    <p
      v-if="error"
      class="search-box__error m-0 mt-1.5 text-[13px] leading-[1.4] text-brand-hover"
      :class="variant === 'compact' ? 'absolute top-[calc(100%+6px)] right-0 z-50 m-0 max-w-[min(320px,calc(100vw-32px))] rounded-lg border border-line bg-surface px-2.5 py-1.5 shadow-[0_4px_14px_rgba(17,24,39,0.12)]' : ''"
      role="alert"
    >
      {{ error }}
    </p>
  </form>
</template>
