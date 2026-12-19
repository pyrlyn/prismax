---
title: sqlite-net adapter
tags: [prismax, guide]
---

# sqlite-net adapter

`prismax generate --config prisma.config.ts --generator sqlite-net --out generated`
uses an official Prisma 8 SQLite contract to generate attributed C# models for
praeclarum's sqlite-net-pcl. This adapter is independent of EF Core.

Models map existing tables and columns; they do not create migrations. The
supported slice is simple nullable/non-null scalars, mapped portable names,
single-column keys and integer identity. Other defaults, relationships, indexes
and unsupported field shapes fail without writing files.

The .NET 10.0.405 fixture pins sqlite-net-pcl 1.11.285 and its native SQLite
packages through a NuGet lockfile. It tests mapped CRUD against independent
SQLite DDL in a disposable file, using a new connection for reread and absence.
