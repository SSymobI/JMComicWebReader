<script setup lang="ts">
const panels = [
  '/carousel/bg_1.webp',
  '/carousel/bg_2.webp',
  '/carousel/bg_3.webp',
  '/carousel/bg_4.webp',
  '/carousel/bg_5.webp',
];
</script>

<template>
  <div class="carousel-background pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-[0.16]" aria-hidden="true">
    <div class="carousel-background__track flex h-full w-max animate-carousel-scroll will-change-transform motion-reduce:animate-none">
      <div
        v-for="copy in 2"
        :key="copy"
        class="carousel-background__set flex shrink-0 gap-6 px-3 py-6"
      >
        <img
          v-for="src in panels"
          :key="`${copy}-${src}`"
          class="carousel-background__panel block h-auto w-[min(52vw,460px)] rounded-2xl border-2 border-muted object-cover"
          :src="src"
          alt=""
          draggable="false"
        >
      </div>
    </div>
    <div class="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(245_246_248_/_20%)_0%,rgb(245_246_248_/_72%)_100%)]" />
  </div>
</template>
