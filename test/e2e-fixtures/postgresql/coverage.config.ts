import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-postgres/config';

// The coverage check supplies one absolute fixture path at a time.
const contract = process.env['PRISMAX_COVERAGE_CONTRACT'] ?? './prisma8-supported.prisma';
export default definePrismaConfig({ orm: defineConfig({ contract }) });
