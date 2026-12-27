<script setup lang="ts">
import AppHeader from './AppHeader.vue';

withDefaults(defineProps<{
  drawerOpen: boolean;
  sidebarCollapsed?: boolean;
  headerCollapsed?: boolean;
}>(), {
  sidebarCollapsed: false,
  headerCollapsed: false,
});

defineEmits<{
  'update:drawerOpen': [value: boolean];
}>();
</script>

<template>
  <div class="comic-shell flex h-dvh min-w-0 flex-col overflow-hidden">
    <AppHeader :collapsed="headerCollapsed" />
    <div class="comic-container relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <main
        id="main-content"
        class="comic-main flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <slot />
      </main>
      <aside
        class="comic-aside relative hidden min-h-0 shrink-0 overflow-visible border-l border-line bg-surface transition-[width,border-color] duration-300 ease-out motion-reduce:transition-none lg:block"
        :class="sidebarCollapsed ? 'w-0 border-l-0' : 'w-[360px]'"
        aria-label="漫画信息"
      >
        <slot name="sidebar" :drawer-open="drawerOpen" :sidebar-collapsed="sidebarCollapsed" />
      </aside>
    </div>
  </div>
</template>
