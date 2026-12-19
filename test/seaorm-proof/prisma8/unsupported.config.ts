// The same real CLI also emits a contract with a deliberately unsupported default.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-sqlite/config';

export default definePrismaConfig({
  parent: false,
  orm: defineConfig({ contract: './unsupported.prisma' }),
  skills: { check: false },
});
