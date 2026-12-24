<script setup lang="ts">
defineProps<{
  title: string;
  description?: string;
}>();
</script>

<template>
  <section class="error-state flex w-full flex-1 flex-col items-center justify-center gap-2.5 px-5 py-10 text-center" role="alert">
    <h2 class="error-state__title m-0 text-xl font-bold leading-[1.4] text-primary-text">
      {{ title }}
    </h2>
    <p v-if="description" class="error-state__description m-0 text-sm leading-[1.6] text-secondary-text">
      {{ description }}
    </p>
    <div
      class="error-state__actions mt-2 flex flex-wrap items-center justify-center gap-3 [&_a]:inline-flex [&_a]:min-h-10 [&_a]:cursor-pointer [&_a]:items-center [&_a]:justify-center [&_a]:rounded-[10px] [&_a]:border [&_a]:border-line [&_a]:bg-surface [&_a]:px-[18px] [&_a]:text-sm [&_a]:font-semibold [&_a]:text-primary-text [&_a]:no-underline [&_button]:inline-flex [&_button]:min-h-10 [&_button]:cursor-pointer [&_button]:items-center [&_button]:justify-center [&_button]:rounded-[10px] [&_button]:border [&_button]:border-brand [&_button]:bg-brand [&_button]:px-[18px] [&_button]:text-sm [&_button]:font-semibold [&_button]:text-white [&_button:hover]:bg-brand-hover"
    >
      <slot />
    </div>
  </section>
</template>
