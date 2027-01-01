import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Tests also import modules below the entry points, which do not choose how the engine is loaded.
    setupFiles: ['src/engine-node.ts'],
    // Upstream Prisma test files fetched by scripts/copy_prisma_tests.py are reference material, not tests.
    exclude: ['**/node_modules/**', 'tests-reference/**'],
  },
});
