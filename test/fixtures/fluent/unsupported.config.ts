// The official project-local Prisma 8 CLI emits the Fluent SQLite test contract.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-sqlite/config';

export default definePrismaConfig({
  parent: false,
  orm: defineConfig({ contract: './unsupported.prisma' }),
  skills: { check: false },
});
