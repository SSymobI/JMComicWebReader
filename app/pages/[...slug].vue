<script setup lang="ts">
import ErrorState from '@/components/ErrorState.vue';
import { usePageTitle } from '@/lib/seo/title';

usePageTitle(() => '页面不存在 · JM Reader');
</script>

<template>
  <main id="main-content" class="not-found-page flex min-h-[60vh] flex-1 items-center justify-center px-4 py-6">
    <ErrorState class="max-w-[480px]" title="页面不存在" description="你访问的页面不存在或已被移除">
      <NuxtLink to="/">
        返回首页
      </NuxtLink>
    </ErrorState>
  </main>
</template>
