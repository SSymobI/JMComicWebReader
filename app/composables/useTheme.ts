import type { Theme } from '@/lib/theme/theme';
import { computed, ref } from 'vue';
import {
  parseStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
} from '@/lib/theme/theme';

const explicitTheme = ref<Theme | null>(null);
const systemTheme = ref<Theme>('light');
const effectiveTheme = computed<Theme>(() => resolveTheme(
  explicitTheme.value,
  systemTheme.value === 'dark',
));
const isDark = computed(() => effectiveTheme.value === 'dark');

let initialized = false;
let mediaQuery: MediaQueryList | null = null;

function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

function handleSystemThemeChange(event: MediaQueryListEvent): void {
  systemTheme.value = event.matches ? 'dark' : 'light';
  applyTheme(effectiveTheme.value);
}

function initTheme(): void {
  if (initialized || typeof window === 'undefined') {
    return;
  }
  initialized = true;
  try {
    explicitTheme.value = parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  }
  catch {
    explicitTheme.value = null;
  }
  if (typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    systemTheme.value = mediaQuery.matches ? 'dark' : 'light';
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    }
    else {
      mediaQuery.addListener(handleSystemThemeChange);
    }
  }
  applyTheme(effectiveTheme.value);
}

function setTheme(theme: Theme): void {
  explicitTheme.value = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
  catch {
    // Theme still applies for the current page when storage is unavailable.
  }
  applyTheme(theme);
}

function toggleTheme(): void {
  setTheme(effectiveTheme.value === 'dark'
    ? 'light'
    : 'dark');
}

export function useTheme() {
  initTheme();
  return {
    theme: effectiveTheme,
    isDark,
    setTheme,
    toggleTheme,
  };
}
