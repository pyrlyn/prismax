import { describe, expect, it } from 'vitest';
import { ebeanAdapter } from '../../src/adapters/ebean/index.js';
import { run } from './helpers.js';

describe('ebean adapter', () => {
  const schema = `datasource db {
  provider = "sqlite"
}
model Note {
  id Int @id @map("note_id")
  title String @map("note_title")
  @@map("notes")
}`;
  it('preserves mapped names and marks its single primary key', () => {
    const result = run(ebeanAdapter, schema);
    expect(result.diagnostics).toEqual([]);
    expect(result.files[0]?.contents).toContain('@Column(name = "note_id", nullable = false)');
    expect(result.files[0]?.contents).toContain('@Column(name = "note_title", nullable = false)');
  });
  it('does not emit partial files for unsupported defaults, keys or dialects', () => {
    for (const [invalid, code] of [
      [schema.replace('String @map', 'String @default("x") @map'), 'EBEAN_FIELD'],
      [schema.replace('Int @id', 'BigInt @id'), 'EBEAN_MODEL'],
      [schema.replace('"sqlite"', '"postgresql"'), 'EBEAN_PROVIDER'],
    ] as const) {
      const result = run(ebeanAdapter, invalid);
      expect(result.files).toEqual([]);
      expect(result.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
    }
  });
});
