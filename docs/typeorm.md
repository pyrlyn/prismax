# TypeORM adapter (SQLite)

```sh
prismax generate --adapter typeorm --schema schema.prisma --out generated
```

The generated `entities.ts` exports one decorator-free `entity_<PrismaModel>`
per model. Use them in a TypeORM DataSource's `entities` option. TypeORM and
your SQLite driver belong in the consuming application; they are not
runtime dependencies of the generator. Local integration tests exercise
TypeORM 1.1.4 with SQL.js 1.17.0 using a fresh SQLite database in memory.
TypeORM's own Node requirement is separate from Prismax's runtime minimum.

The adapter preserves Prisma field names as entity properties and
`@map`/`@@map` names as database identifiers. The supported slice includes
SQLite text, Boolean, integer, real, datetime and blob columns; explicit
nullability; single and ordered composite primary keys; single integer
`autoincrement()`; `now()` on DateTime; and verified scalar defaults.

Relations, explicit schemas, non-SQLite providers, secondary/unique
indexes, unsupported scalar types/defaults, custom primary-key names
and `@updatedAt` fail closed with diagnostics and no generated file.
This adapter does not perform migrations or connect to your database.

Programmatic users can import `typeormAdapter` from
`prisma-x/adapters/typeorm`. See [TypeORM EntitySchema documentation](https://typeorm.io/docs/entity/separating-entity-definition/).
