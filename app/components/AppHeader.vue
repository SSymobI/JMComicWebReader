<script setup lang="ts">
import GitHubLink from './GitHubLink.vue';
import SearchBox from './SearchBox.vue';
import ThemeToggle from './ThemeToggle.vue';

withDefaults(defineProps<{
  collapsed?: boolean;
}>(), {
  collapsed: false,
});

const logoUrl = '/favicon.ico';
</script>

<template>
  <header
    class="app-header z-40 flex shrink-0 flex-col overflow-hidden border-b bg-surface transition-[height,opacity,border-color] duration-200 ease-out motion-reduce:transition-none"
    :class="collapsed
      ? 'h-0 border-transparent opacity-0 max-lg:pointer-events-none lg:h-16 lg:border-line lg:opacity-100'
      : 'h-14 border-line opacity-100 lg:h-16'"
    :aria-hidden="collapsed ? 'true' : undefined"
    :inert="collapsed || undefined"
  >
    <div class="app-header__inner flex h-14 w-full shrink-0 items-center gap-2 px-3 lg:h-16 lg:gap-4 lg:px-6">
      <NuxtLink to="/" class="app-header__brand inline-flex shrink-0 items-center gap-2 font-bold text-primary-text no-underline" aria-label="JM Reader 首页">
        <img
          :src="logoUrl"
          alt=""
          width="34"
          height="34"
          class="app-header__badge block size-[34px] shrink-0 rounded-full object-cover"
        >
        <span class="app-header__name whitespace-nowrap text-[17px] max-[479px]:hidden">JM Reader</span>
      </NuxtLink>
      <div class="app-header__search flex min-w-0 flex-1 justify-center">
        <SearchBox variant="compact" />
      </div>
      <div class="app-header__actions flex shrink-0 items-center gap-1">
        <ThemeToggle />
        <GitHubLink class="app-header__github inline-flex size-10 shrink-0 items-center justify-center rounded-full text-secondary-text transition-colors duration-150 ease-linear hover:bg-subtle-bg hover:text-primary-text" />
      </div>
    </div>
  </header>
</template>
