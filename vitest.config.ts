// Tests (vitest). Its own config, so that Vite's (whose root is the interface, src/ui) is never picked up instead.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
});
