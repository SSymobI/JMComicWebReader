<script setup lang="ts">
import { useTheme } from '@/composables/useTheme';

const { isDark, toggleTheme } = useTheme();
</script>

<template>
  <button
    type="button"
    class="theme-toggle inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface/90 p-0 text-secondary-text shadow-[var(--shadow-float)] backdrop-blur transition-colors duration-150 ease-linear hover:bg-subtle-bg hover:text-primary-text"
    role="switch"
    :aria-checked="isDark ? 'true' : 'false'"
    aria-label="黑暗模式"
    :title="isDark ? '切换到浅色模式' : '切换到黑暗模式'"
    @click="toggleTheme"
  >
    <svg
      v-if="isDark"
      class="theme-toggle__icon theme-toggle__icon--moon size-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
    </svg>
    <svg
      v-else
      class="theme-toggle__icon theme-toggle__icon--sun size-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
    </svg>
  </button>
</template>
