import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-mysql/config';

export default definePrismaConfig({ orm: defineConfig({ contract: './unsupported.prisma' }) });
