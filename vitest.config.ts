import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    vue(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./app', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['app/**/*.{ts,vue}', 'shared/**/*.ts', 'server/**/*.ts'],
      exclude: [
        '**/*.d.ts',
        'app/types/**',
        'app/app.vue',
        'node_modules/**',
        '.nuxt/**',
        'dist/**',
      ],
    },
  },
});
