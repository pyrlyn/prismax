// Keep authenticated MongoDB persistence tests outside the unit suite.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/e2e-fixtures/mongodb/mongoose.live.ts'],
    testTimeout: 90_000,
  },
});
