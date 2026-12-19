// Verify supported and unsupported Prisma 8 MongoDB contract semantics.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mongooseAdapter } from '../src/adapters/mongoose/index.js';
import { generate } from '../src/index.js';
import { prisma8MongoToPsl } from '../src/prisma8-mongo.js';

const read = (): any => JSON.parse(readFileSync(new URL('./e2e-fixtures/mongodb/prisma8-native-contract.json', import.meta.url), 'utf8'));
const member = (contract: any): any => contract.domain.namespaces.unbound.models.Member;

describe('Prisma 8 emitted MongoDB contract', () => {
  it('lowers a real version-8 artifact to the existing Mongoose generator', () => {
    const schema = prisma8MongoToPsl(read());
    expect(schema).toContain('id String @id @default(auto()) @map("_id") @db.ObjectId');
    expect(schema).toContain('id String @id @map("_id")\n');
    expect(schema).toContain('createdAt DateTime @default(now()) @map("created_at")');
    expect(schema).toContain('addresses Address[] @map("address_book")');
    expect(schema).toContain('watchers String[] @db.ObjectId');
    expect(schema).toContain('address Address? @map("primary_address")');
    expect(schema).not.toContain('@default(-2)');
    const generated = generate(schema, mongooseAdapter);
    expect(generated.ok).toBe(true);
    if (generated.ok) {
      expect(generated.value.diagnostics ?? []).toEqual([]);
      expect(generated.value.files.map(({ path }) => path)).toEqual(['schema.mjs']);
    }
  });

  it('accepts absent execution metadata without inventing a creation default', () => {
    const value = read();
    delete value.execution;
    const schema = prisma8MongoToPsl(value);
    expect(schema).toContain('createdAt DateTime @map("created_at")');
    expect(schema).not.toContain('@default(now())');
  });

  it('refuses legacy Int64-as-number instead of narrowing it to BSON int32', () => {
    const value = read();
    member(value).fields.rank.type.codecId = 'mongo/int64Number@1';
    expect(() => prisma8MongoToPsl(value)).toThrow(/unsupported BSON codec/);
  });

  it.each(['list', 'elements'])('refuses nullable %s', (kind) => {
    const value = read();
    if (kind === 'list') member(value).fields.labels.nullable = true;
    else member(value).fields.labels.many.elementNullable = true;
    expect(() => prisma8MongoToPsl(value)).toThrow(/nullable list/);
  });

  it('refuses a lost validator invariant and unknown default', () => {
    const bad = read();
    bad.storage.namespaces.unbound.entries.collection.e2e_members.validator.jsonSchema.required.pop();
    expect(() => prisma8MongoToPsl(bad)).toThrow(/schema validator/);
    const value = read();
    value.execution.mutations.defaults[0].onCreate.id = 'uuid';
    expect(() => prisma8MongoToPsl(value)).toThrow(/unsupported default/);
  });

  it('refuses related models and extra storage directives', () => {
    const value = read();
    member(value).relations.author = {};
    expect(() => prisma8MongoToPsl(value)).toThrow(/relations/);
    const extra = read();
    extra.storage.namespaces.unbound.entries.index = {};
    expect(() => prisma8MongoToPsl(extra)).toThrow(/unexpected property index/);
  });
});
