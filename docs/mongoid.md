---
title: Mongoid adapter
tags: [prismax, guide]
---

# Mongoid adapter

`prismax generate --generator mongoid --config prisma.config.ts --out generated`
uses the official Prisma 8 MongoDB contract emitter and generates Ruby Mongoid
documents. It maps existing collections, not migrations or index management.
The supported slice is automatic BSON ObjectId primary keys, mapped
String, Boolean and Float fields, including nullable fields. Other defaults,
references, embedded types, arrays and unsupported field types fail closed.

The authenticated MongoDB fixture exercises real Mongoid insert, read, update,
reread, raw BSON field mapping, delete and absence in a disposable database.
Use the pinned Ruby version and Gemfile lock with `scripts/check_mongoid.sh`.
