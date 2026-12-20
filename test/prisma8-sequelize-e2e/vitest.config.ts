import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/prisma8-sequelize-e2e/**/*.e2e.ts'] },
});
