import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // the built page works from any folder
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
