<script setup lang="ts">
withDefaults(defineProps<{
  label?: string;
}>(), {
  label: '正在加载漫画信息',
});
</script>

<template>
  <div class="info-skeleton flex flex-col gap-3.5 rounded-xl border border-line bg-surface p-5" aria-busy="true" :aria-label="label">
    <div class="info-skeleton__cover aspect-[2/3] w-[120px] animate-skeleton-pulse rounded-[10px] bg-line motion-reduce:animate-none" aria-hidden="true" />
    <div class="info-skeleton__lines flex flex-col gap-2" aria-hidden="true">
      <div class="info-skeleton__line info-skeleton__line--title h-[18px] w-[78%] animate-skeleton-pulse rounded-md bg-line motion-reduce:animate-none" />
      <div class="info-skeleton__line info-skeleton__line--short h-[18px] w-[45%] animate-skeleton-pulse rounded-md bg-line motion-reduce:animate-none" />
    </div>
    <div class="info-skeleton__stats grid grid-cols-4 gap-2" aria-hidden="true">
      <div v-for="index in 4" :key="index" class="info-skeleton__stat h-11 animate-skeleton-pulse rounded-lg bg-line motion-reduce:animate-none" />
    </div>
    <div class="info-skeleton__tags flex gap-2" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="info-skeleton__tag h-6 w-16 animate-skeleton-pulse rounded-full bg-line motion-reduce:animate-none" />
    </div>
    <div class="info-skeleton__block h-24 animate-skeleton-pulse rounded-lg bg-line motion-reduce:animate-none" aria-hidden="true" />
    <div class="info-skeleton__chapters flex flex-col gap-2" aria-hidden="true">
      <div v-for="index in 4" :key="index" class="info-skeleton__chapter h-9 animate-skeleton-pulse rounded-lg bg-line motion-reduce:animate-none" />
    </div>
  </div>
</template>
