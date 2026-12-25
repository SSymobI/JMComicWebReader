import { describe, expect, it } from 'vitest';
import {
  parseStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
} from '@/lib/theme/theme';

describe('theme helpers', () => {
  it('parses only supported stored values', () => {
    expect(THEME_STORAGE_KEY).toBe('jm-theme:v1');
    expect(parseStoredTheme('light')).toBe('light');
    expect(parseStoredTheme('dark')).toBe('dark');
    expect(parseStoredTheme('system')).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
  });

  it('prefers an explicit theme and otherwise follows the system', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });
});
