// Configure official Prisma 8 emission for the unsupported MongoDB fixture.
import { definePrismaConfig } from 'prisma/config';
import { defineConfig } from '@prisma/orm-mongo/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: './unsupported.prisma',
    // contract emit needs configuration, but it never connects to this URL.
    db: { connection: 'mongodb://127.0.0.1:1/prismax_contract_only' },
  }),
});
