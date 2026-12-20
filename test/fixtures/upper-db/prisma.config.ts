import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-sqlite/config';

export default definePrismaConfig({
  parent: false,
  orm: defineConfig({ contract: './schema.prisma' }),
  skills: { check: false },
});
