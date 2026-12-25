export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'jm-theme:v1';

export function parseStoredTheme(value: string | null): Theme | null {
  return value === 'light' || value === 'dark'
    ? value
    : null;
}

export function resolveTheme(stored: Theme | null, systemPrefersDark: boolean): Theme {
  if (stored) {
    return stored;
  }
  return systemPrefersDark ? 'dark' : 'light';
}
