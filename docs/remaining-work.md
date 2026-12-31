---
title: Remaining work
tags:
  - prismax
  - overview
---

# Remaining work

State as of 2026-12-31. The parser, the neutral IR, the CLI, the adapters listed in [[Home]] and
the first Prisma 8 contract bridge work and are tested in CI. Nothing is published: `prisma-x` is
not on npm and the repository has no tags. The milestones in the [development plan](../PLAN.md)
are done; this note lists what is left.

Priorities: P1 blocks the first release, P2 is planned scope, P3 is polish.

## P1

- [ ] **Choose a license.** There is no LICENSE file and no `license` field in
      [package.json](../package.json). Done when both exist. Source: [[publishing#Limitations]].
- [ ] **Publish the first version of `prisma-x`.** Add a changelog, prepare the first release branch
      by hand and set the repository options the release workflow needs. Done when
      `npm install prisma-x` works and [[Status]] says so. Source: [[Releasing]], [[publishing]].

## P2

- [ ] **Relations, foreign keys and indexes in the Prisma 8 bridge.** Contracts with relations,
      foreign keys or secondary indexes are rejected today, so most real schemas cannot use
      `prismax generate --config`. Done when they reach the IR and the adapters that support them.
      Source: [[prisma8]], [[e2e-schema-coverage]].
- [ ] **Views.** The parser does not enable the `views` preview feature. Done when a schema with a
      view parses and adapters either generate it or report it. Source: [README](../README.md)
      roadmap, [[core-ir#Limitations]].
- [ ] **Decide on SQLite for the sqlc adapter.** `main` supports PostgreSQL only;
      [#59](https://github.com/pyrlyn/prismax/pull/59) holds an older SQLite version that conflicts with `main`. Done when it
      is ported in a new pull request or closed.

## P3

- [ ] **Browser build.** Ship the wasm-bindgen `web` target next to the Node.js one. Source:
      [README](../README.md) roadmap.
- [ ] **Legacy `generator` block.** Run prismax from a pre-v8 Prisma `generator` block. Prisma 8 does
      not use it, so confirm first that it is still wanted. Source: [README](../README.md) roadmap.
- [ ] **Index details and `relationMode`.** The IR carries index fields and names only, and ignores
      `relationMode = "prisma"`. Source: [[core-ir#Limitations]].
- [ ] **Refresh the notes.** [[Overview]] and [[core-ir]] still say that multi-file schemas and
      composite types are not supported, and [[Build]] and [[publishing]] describe an older release
      setup. Done when they match the README and the workflows.

## In progress

- [#58](https://github.com/pyrlyn/prismax/pull/58): Fluent adapter from an old branch. The adapter is already on `main`
  through [#55](https://github.com/pyrlyn/prismax/pull/55), so it looks safe to close.
- [#59](https://github.com/pyrlyn/prismax/pull/59): SQLite for the sqlc adapter, conflicts with `main`.
- [#60](https://github.com/pyrlyn/prismax/pull/60): a SonarCloud job, conflicts with `main`. A SonarCloud check already runs on
  pull requests, so decide whether the job is needed.
- [#57](https://github.com/pyrlyn/prismax/issues/57): dependency updates.
