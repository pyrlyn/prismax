---
title: prismax documentation
tags:
  - prismax
  - moc
---

# prismax documentation

Map of the documentation vault. The planned npm package name is `prisma-x`; the command
is `prismax`.

## Start here

- [[Status]]: availability and current installation path.
- [[Overview]]: what the project is and what works today
- [[remaining-work|Remaining work]]: what is left to do, by priority
- [[Usage]]: install, the CLI and the library API
- [[Build]]: toolchain, build, tests and release workflow

## Design

- [[Architecture]]: the pipeline from schema text to generated files
- [[Modules]]: every source module, its entry points and dependencies

## Reference

- [[parser]]: the wasm engine wrapper, result and error types
- [[core-ir|Core IR]]: the neutral IR and what `buildIr` resolves
- [[adapters]]: the adapter contract and how to write an adapter
- [[cli|CLI]]: options, streams and exit codes
- [[prisma8|Prisma 8 contracts]]: generate from the official CLI contract artifact
- [[prisma8-mongo|Prisma 8 MongoDB contract import]]: supported fields and explicit limitations

### Adapters

- [[beanie|Beanie adapter]]: standalone Python MongoDB documents
- [[bun|Bun Go ORM adapter]]: Go models for SQLite
- [[cycle|Cycle ORM adapter]]: generated PHP entities and SQLite CRUD
- [[diesel|Diesel adapter]]: generated `schema.rs` and `models.rs`, type mapping, diagnostics
- [[doctrine|Doctrine adapter]]: generated PHP 8 entities for SQLite
- [[drizzle|Drizzle adapter]]: PostgreSQL schema generation and isolated CRUD proof
- [[ebean|Ebean SQLite adapter]]: generated Java entities and SQLite CRUD
- [[efcore|EF Core SQLite adapter]]: C# entities and DbContext for SQLite
- [[ent|Ent Go adapter]]: generated Go schemas and the supported PostgreSQL slice
- [[gorm|GORM adapter]]: Go models for existing SQLite databases
- [[hibernate|Hibernate adapter]]: Jakarta Persistence entities and PostgreSQL CRUD
- [[exposed|JetBrains Exposed adapter]]: generated Kotlin SQLite tables and CRUD proof
- [[jooq|jOOQ adapter]]: DDLDatabase metadata for offline jOOQ code generation
- [[ktorm|Ktorm SQLite adapter]]: generated Kotlin table definitions and CRUD
- [[mikroorm|MikroORM SQLite adapter]]: generated entity mappings and live CRUD
- [[mongoengine|MongoEngine adapter]]: standalone Python MongoDB documents
- [[mongoid|Mongoid adapter]]: Ruby Mongoid documents for MongoDB
- [[mongoose|Mongoose adapter]]: MongoDB schemas and embedded documents
- [[mybatis-plus|MyBatis-Plus adapter]]: typed Java entities and mappers
- [[peewee|Peewee adapter]]: generated SQLite `models.py`, type mapping, diagnostics
- [[rbatis|RBatis adapter]]: Rust models for SQLite
- [[searchlight|SearchLight adapter]]: Julia models for existing SQLite tables
- [[sequelize|Sequelize adapter]]: generated SQLite models, mappings and diagnostics
- [[sqlalchemy|SQLAlchemy adapter]]: generated `models.py`, type mapping, diagnostics
- [[sqlc|sqlc adapter]]: PostgreSQL schema and Go SQL compiler configuration
- [[sqlite-net|sqlite-net SQLite adapter]]: C# attributed models for sqlite-net
- [[toasty|Toasty adapter]]: Rust models for SQLite
- [[tortoise|Tortoise ORM adapter]]: async SQLite models for a documented subset, diagnostics
- [[typeorm|TypeORM adapter]]: decorator-free SQLite entities, mappings and diagnostics
- [[upper-db|upper/db adapter]]: Go mappings for SQLite
- [[fluent|Vapor Fluent SQLite adapter]]: Swift models for SQLite with pinned FluentKit CRUD proof

## Testing and release

- [[e2e-schema-coverage|End-to-end schema fixture coverage]]: SQL generation and explicit native Prisma 8 limits
- [[mongodb-cli-e2e|MongoDB contract and CLI tests]]: fixture generation and live Mongoose CRUD
- [[reference-tests|Reference tests]]: cases ported from Prisma's validation suite
- [[publishing|CI and npm publishing]]: the npm release workflow
- [[Releasing]]: preparing and publishing a release through a release pull request

## Repository files

- [README](../README.md)
- [Development plan](../PLAN.md)
- [Brand assets](../brand/README.md)
