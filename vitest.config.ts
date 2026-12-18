import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Web source alias, matching apps/web/vite.config.ts.
      '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)),
    },
  },
  test: {
    include: ['api/**/*.test.ts', 'apps/api/**/*.test.ts', 'apps/web/**/*.test.ts', 'packages/**/*.test.ts'],
  },
});
