// The database proof is required in its dedicated PostgreSQL service job.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/prisma8-drizzle-e2e/*.e2e.ts'] },
});
