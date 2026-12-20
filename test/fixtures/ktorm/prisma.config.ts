// The official project-local Prisma 8 CLI emits the Ktorm SQLite test contract.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-sqlite/config';

export default definePrismaConfig({
  parent: false,
  orm: defineConfig({ contract: process.env['PRISMAX_KTORM_CONTRACT'] ?? './contract.prisma' }),
  skills: { check: false },
});
