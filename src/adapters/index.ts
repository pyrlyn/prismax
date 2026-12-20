/** Built-in adapters by name, as used by the CLI. */
import type { Adapter } from '../core/adapter.js';
import { beanieAdapter } from './beanie/index.js';
import { bunAdapter } from './bun/index.js';
import { cycleAdapter } from './cycle/index.js';
import { dieselAdapter } from './diesel/index.js';
import { doctrineAdapter } from './doctrine/index.js';
import { drizzleAdapter } from './drizzle/index.js';
import { ebeanAdapter } from './ebean/index.js';
import { efcoreAdapter } from './efcore/index.js';
import { entAdapter } from './ent/index.js';
import { exposedAdapter } from './exposed/index.js';
import { fluentAdapter } from './fluent/index.js';
import { gormAdapter } from './gorm/index.js';
import { hibernateAdapter } from './hibernate/index.js';
import { jooqAdapter } from './jooq/index.js';
import { ktormAdapter } from './ktorm/index.js';
import { mikroormAdapter } from './mikroorm/index.js';
import { mongoengineAdapter } from './mongoengine/index.js';
import { mongoidAdapter } from './mongoid/index.js';
import { mongooseAdapter } from './mongoose/index.js';
import { mybatisPlusAdapter } from './mybatis-plus/index.js';
import { peeweeAdapter } from './peewee/index.js';
import { rbatisAdapter } from './rbatis/index.js';
import { seaormAdapter } from './seaorm/index.js';
import { searchlightAdapter } from './searchlight/index.js';
import { sequelizeAdapter } from './sequelize/index.js';
import { sqlalchemyAdapter } from './sqlalchemy/index.js';
import { sqlcAdapter } from './sqlc/index.js';
import { sqliteNetAdapter } from './sqlite-net/index.js';
import { toastyAdapter } from './toasty/index.js';
import { tortoiseAdapter } from './tortoise/index.js';
import { typeormAdapter } from './typeorm/index.js';
import { upperDbAdapter } from './upper-db/index.js';

export const adapters: Readonly<Record<string, Adapter>> = {
  beanie: beanieAdapter,
  bun: bunAdapter,
  cycle: cycleAdapter,
  diesel: dieselAdapter,
  doctrine: doctrineAdapter,
  drizzle: drizzleAdapter,
  ebean: ebeanAdapter,
  efcore: efcoreAdapter,
  ent: entAdapter,
  exposed: exposedAdapter,
  fluent: fluentAdapter,
  gorm: gormAdapter,
  hibernate: hibernateAdapter,
  jooq: jooqAdapter,
  ktorm: ktormAdapter,
  mikroorm: mikroormAdapter,
  mongoengine: mongoengineAdapter,
  mongoid: mongoidAdapter,
  mongoose: mongooseAdapter,
  'mybatis-plus': mybatisPlusAdapter,
  peewee: peeweeAdapter,
  rbatis: rbatisAdapter,
  seaorm: seaormAdapter,
  searchlight: searchlightAdapter,
  sequelize: sequelizeAdapter,
  sqlalchemy: sqlalchemyAdapter,
  sqlc: sqlcAdapter,
  'sqlite-net': sqliteNetAdapter,
  toasty: toastyAdapter,
  tortoise: tortoiseAdapter,
  typeorm: typeormAdapter,
  'upper-db': upperDbAdapter,
};
