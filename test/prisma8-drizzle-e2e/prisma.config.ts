// Use the official PostgreSQL facade for Prisma 8 contract emission.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-postgres/config';

export default definePrismaConfig({
  orm: defineConfig({ contract: './contract.prisma' }),
});
