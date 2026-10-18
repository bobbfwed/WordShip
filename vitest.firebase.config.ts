import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/firebase-emulator/**/*.test.ts'],
    environment: 'node',
    // Each file clears the same demo database; concurrent files would erase one another's fixtures.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
