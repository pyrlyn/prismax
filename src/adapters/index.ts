/** Built-in adapters by name, as used by the CLI. */
import type { Adapter } from '../core/adapter.js';
import { seaormAdapter } from './seaorm/index.js';
import { peeweeAdapter } from './peewee/index.js';
import { cycleAdapter } from './cycle/index.js';
import { dieselAdapter } from './diesel/index.js';
import { drizzleAdapter } from './drizzle/index.js';
import { entAdapter } from './ent/index.js';
import { gormAdapter } from './gorm/index.js';
import { hibernateAdapter } from './hibernate/index.js';
import { mongooseAdapter } from './mongoose/index.js';
import { sqlalchemyAdapter } from './sqlalchemy/index.js';
import { typeormAdapter } from './typeorm/index.js';

export const adapters: Readonly<Record<string, Adapter>> = {
  seaorm: seaormAdapter,
  cycle: cycleAdapter,
  diesel: dieselAdapter,
  peewee: peeweeAdapter,
  drizzle: drizzleAdapter,
  ent: entAdapter,
  gorm: gormAdapter,
  hibernate: hibernateAdapter,
  mongoose: mongooseAdapter,
  sqlalchemy: sqlalchemyAdapter,
  typeorm: typeormAdapter,
};
