/** Built-in adapters by name, as used by the CLI. */
import type { Adapter } from '../core/adapter.js';
import { searchlightAdapter } from './searchlight/index.js';
import { seaormAdapter } from './seaorm/index.js';
import { peeweeAdapter } from './peewee/index.js';
import { cycleAdapter } from './cycle/index.js';
import { sqliteNetAdapter } from './sqlite-net/index.js';
import { bunAdapter } from './bun/index.js';
import { dieselAdapter } from './diesel/index.js';
import { fluentAdapter } from './fluent/index.js';
import { efcoreAdapter } from './efcore/index.js';
import { doctrineAdapter } from './doctrine/index.js';
import { drizzleAdapter } from './drizzle/index.js';
import { ebeanAdapter } from './ebean/index.js';
import { entAdapter } from './ent/index.js';
import { exposedAdapter } from './exposed/index.js';
import { gormAdapter } from './gorm/index.js';
import { hibernateAdapter } from './hibernate/index.js';
import { beanieAdapter } from './beanie/index.js';
import { ktormAdapter } from './ktorm/index.js';
import { mikroormAdapter } from './mikroorm/index.js';
import { mongoengineAdapter } from './mongoengine/index.js';
import { jooqAdapter } from './jooq/index.js';
import { mybatisPlusAdapter } from './mybatis-plus/index.js';
import { mongooseAdapter } from './mongoose/index.js';
import { mongoidAdapter } from './mongoid/index.js';
import { sequelizeAdapter } from './sequelize/index.js';
import { sqlcAdapter } from './sqlc/index.js';
import { sqlalchemyAdapter } from './sqlalchemy/index.js';
import { toastyAdapter } from './toasty/index.js';
import { rbatisAdapter } from './rbatis/index.js';
import { upperDbAdapter } from './upper-db/index.js';
import { tortoiseAdapter } from './tortoise/index.js';
import { typeormAdapter } from './typeorm/index.js';

export const adapters: Readonly<Record<string, Adapter>> = {
  searchlight: searchlightAdapter,
  seaorm: seaormAdapter,
  cycle: cycleAdapter,
  bun: bunAdapter,
  diesel: dieselAdapter,
  fluent: fluentAdapter,
  'sqlite-net': sqliteNetAdapter,
  efcore: efcoreAdapter,
  doctrine: doctrineAdapter,
  peewee: peeweeAdapter,
  drizzle: drizzleAdapter,
  ebean: ebeanAdapter,
  ent: entAdapter,
  gorm: gormAdapter,
  hibernate: hibernateAdapter,
  beanie: beanieAdapter,
  ktorm: ktormAdapter,
  mikroorm: mikroormAdapter,
  mongoengine: mongoengineAdapter,
  jooq: jooqAdapter,
  'mybatis-plus': mybatisPlusAdapter,
  mongoose: mongooseAdapter,
  mongoid: mongoidAdapter,
  sequelize: sequelizeAdapter,
  sqlalchemy: sqlalchemyAdapter,
  toasty: toastyAdapter,
  rbatis: rbatisAdapter,
  'upper-db': upperDbAdapter,
  sqlc: sqlcAdapter,
  tortoise: tortoiseAdapter,
  typeorm: typeormAdapter,
  exposed: exposedAdapter,
};
