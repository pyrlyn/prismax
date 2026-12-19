// The official project-local Prisma 8 CLI emits the MikroORM SQLite test contract.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-sqlite/config';

export default definePrismaConfig({
  parent: false,
  orm: defineConfig({ contract: process.env['PRISMAX_MIKROORM_CONTRACT'] ?? './contract.prisma' }),
  skills: { check: false },
});
