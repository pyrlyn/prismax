/** Built-in adapters by name, as used by the CLI. */
import type { Adapter } from '../core/adapter.js';
import { seaormAdapter } from './seaorm/index.js';
import { peeweeAdapter } from './peewee/index.js';
import { dieselAdapter } from './diesel/index.js';
import { drizzleAdapter } from './drizzle/index.js';
import { entAdapter } from './ent/index.js';
import { mongooseAdapter } from './mongoose/index.js';
import { sqlalchemyAdapter } from './sqlalchemy/index.js';
import { mybatisPlusAdapter } from './mybatis-plus/index.js';

export const adapters: Readonly<Record<string, Adapter>> = {
  seaorm: seaormAdapter,
  diesel: dieselAdapter,
  peewee: peeweeAdapter,
  drizzle: drizzleAdapter,
  ent: entAdapter,
  mongoose: mongooseAdapter,
  sqlalchemy: sqlalchemyAdapter,
  'mybatis-plus': mybatisPlusAdapter,
};
