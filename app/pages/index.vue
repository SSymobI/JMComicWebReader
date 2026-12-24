<script setup lang="ts">
import CarouselBackground from '@/components/CarouselBackground.vue';
import GitHubLink from '@/components/GitHubLink.vue';
import HistoryPanel from '@/components/HistoryPanel.vue';
import SearchBox from '@/components/SearchBox.vue';

const logoUrl = '/favicon.ico';
</script>

<template>
  <div class="home-page relative flex min-w-0 flex-1 flex-col">
    <CarouselBackground />
    <GitHubLink class="home-github fixed right-4 top-4 z-20 inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface/90 text-secondary-text shadow-[0_2px_10px_rgba(17,24,39,0.08)] backdrop-blur transition-colors duration-150 ease-linear hover:bg-surface hover:text-primary-text md:right-6 md:top-5" />
    <main
      id="main-content"
      class="home-main relative z-[1] mx-auto flex w-full max-w-[720px] flex-1 flex-col items-center justify-center gap-5 px-4 py-12 md:gap-[22px] md:px-6 md:py-16"
    >
      <NuxtLink to="/" class="home-brand flex flex-col items-center gap-3 text-primary-text no-underline">
        <img
          :src="logoUrl"
          alt=""
          width="56"
          height="56"
          class="home-brand__badge block size-14 shrink-0 rounded-full object-cover shadow-[0_8px_24px_rgba(17,24,39,0.16)] md:size-[72px]"
        >
        <h1 class="home-brand__title m-0 text-[28px] font-extrabold leading-[1.2] tracking-[0.01em] md:text-4xl">
          JM Reader
        </h1>
      </NuxtLink>
      <SearchBox variant="large" />
      <HistoryPanel />
    </main>
  </div>
</template>
