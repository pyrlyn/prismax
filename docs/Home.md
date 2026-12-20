---
title: prismax documentation
tags:
  - prismax
  - moc
---

# prismax documentation

Map of the documentation vault. The package is published under the name `prisma-x`; the command
is `prismax`.

## Start here

- [[Overview]]: what the project is and what works today
- [[Usage]]: install, the CLI and the library API
- [[Build]]: toolchain, build, tests and release workflow

## Design

- [[Architecture]]: the pipeline from schema text to generated files
- [[Modules]]: every source module, its entry points and dependencies

## Reference

- [[parser]]: the wasm engine wrapper, result and error types
- [[core-ir|Core IR]]: the neutral IR and what `buildIr` resolves
- [[adapters]]: the adapter contract and how to write an adapter
- [[cycle|Cycle ORM adapter]]: generated PHP entities and SQLite CRUD
- [[doctrine|Doctrine adapter]]: generated PHP 8 entities for SQLite
- [[diesel|Diesel adapter]]: generated `schema.rs` and `models.rs`, type mapping, diagnostics
- [[peewee|Peewee adapter]]: generated SQLite `models.py`, type mapping, diagnostics
- [[searchlight|SearchLight adapter]]: Julia models for existing SQLite tables
- [[typeorm|TypeORM adapter]]: decorator-free SQLite entities, mappings and diagnostics
- [[sequelize|Sequelize adapter]]: generated SQLite models, mappings and diagnostics
- [[sqlc|sqlc adapter]]: PostgreSQL schema and Go SQL compiler configuration
- [[tortoise|Tortoise ORM adapter]]: async SQLite models for a documented subset, diagnostics
- [[sqlalchemy|SQLAlchemy adapter]]: generated `models.py`, type mapping, diagnostics
- [[ebean|Ebean SQLite adapter]]: generated Java entities and SQLite CRUD
- [[ent|Ent Go adapter]]: generated Go schemas and the supported PostgreSQL slice
- [[toasty|Toasty adapter]]: Rust models for SQLite
- [[rbatis|RBatis adapter]]: Rust models for SQLite
- [[upper-db|upper/db adapter]]: Go mappings for SQLite
- [[bun|Bun Go ORM adapter]]: Go models for SQLite
- [[exposed|JetBrains Exposed adapter]]: generated Kotlin SQLite tables and CRUD proof
- [[gorm|GORM adapter]]: Go models for existing SQLite databases
- [[hibernate|Hibernate adapter]]: Jakarta Persistence entities and PostgreSQL CRUD
- [[beanie|Beanie adapter]]: standalone Python MongoDB documents
- [[ktorm|Ktorm SQLite adapter]]: generated Kotlin table definitions and CRUD
- [[mikroorm|MikroORM SQLite adapter]]: generated entity mappings and live CRUD
- [[mongoengine|MongoEngine adapter]]: standalone Python MongoDB documents
- [[jooq|jOOQ adapter]]: DDLDatabase metadata for offline jOOQ code generation
- [[mybatis-plus|MyBatis-Plus adapter]]: typed Java entities and mappers
- [[mongoose|Mongoose adapter]]: MongoDB schemas and embedded documents
- [[cli|CLI]]: options, streams and exit codes
- [[drizzle|Drizzle adapter]]: PostgreSQL schema generation and isolated CRUD proof
- [[prisma8|Prisma 8 contracts]]: generate from the official CLI contract artifact
- [[prisma8-mongo|Prisma 8 MongoDB contract import]]: supported fields and explicit limitations

- [[fluent|Vapor Fluent SQLite adapter]]
- [[mongoid|Mongoid adapter]]
- [[sqlite-net|sqlite-net SQLite adapter]]
- [[efcore|EF Core SQLite adapter]]

## Testing and release

- [[e2e-schema-coverage|End-to-end schema fixture coverage]]: SQL generation and explicit native Prisma 8 limits
- [[mongodb-cli-e2e|MongoDB contract and CLI tests]]: fixture generation and live Mongoose CRUD
- [[reference-tests|Reference tests]]: cases ported from Prisma's validation suite
- [[publishing|CI and npm publishing]]: the npm release workflow

## Repository files

- [README](../README.md)
- [Development plan](../PLAN.md)
- [Brand assets](../brand/README.md)
