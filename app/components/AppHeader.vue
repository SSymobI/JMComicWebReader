<script setup lang="ts">
import GitHubLink from './GitHubLink.vue';
import SearchBox from './SearchBox.vue';
import ThemeToggle from './ThemeToggle.vue';

const logoUrl = '/favicon.ico';
</script>

<template>
  <header class="app-header z-40 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 md:grid md:h-16 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)_minmax(0,1fr)] md:gap-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)_minmax(0,1fr)]">
    <NuxtLink to="/" class="app-header__brand inline-flex items-center justify-self-start gap-2 font-bold text-primary-text no-underline" aria-label="JM Reader 首页">
      <img
        :src="logoUrl"
        alt=""
        width="34"
        height="34"
        class="app-header__badge block size-[34px] shrink-0 rounded-full object-cover"
      >
      <span class="app-header__name whitespace-nowrap text-[17px] max-[419px]:hidden">JM Reader</span>
    </NuxtLink>
    <div class="app-header__search flex min-w-0 flex-1 justify-end md:justify-center">
      <SearchBox variant="compact" />
    </div>
    <div class="app-header__actions flex shrink-0 items-center justify-self-end gap-1">
      <ThemeToggle />
      <GitHubLink class="app-header__github inline-flex size-10 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors duration-150 ease-linear hover:bg-subtle-bg hover:text-primary-text" />
    </div>
  </header>
</template>
