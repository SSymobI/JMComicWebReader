<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useTheme } from '@/composables/useTheme';
import AppFooter from './components/AppFooter.vue';

const route = useRoute();
const showFooter = computed(() => !route.path.startsWith('/album/') && !route.path.startsWith('/read/'));

useTheme();
</script>

<template>
  <div class="app-root flex min-w-0 flex-1 flex-col">
    <a
      class="skip-link fixed -top-16 left-4 z-[100] rounded-lg bg-primary-text px-4 py-2.5 text-sm font-semibold text-page no-underline transition-[top] duration-150 ease-linear focus:top-3 motion-reduce:transition-none"
      href="#main-content"
    >
      跳到主要内容
    </a>
    <NuxtPage />
    <AppFooter v-if="showFooter" />
  </div>
</template>
