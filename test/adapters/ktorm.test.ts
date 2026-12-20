import { describe, expect, it } from 'vitest';
import { ktormAdapter } from '../../src/adapters/ktorm/index.js';
import { run } from './helpers.js';

describe('ktorm adapter', () => {
  const schema = `datasource db {
  provider = "sqlite"
}
model Note {
  id Int @id @map("note_id")
  title String @map("note_title")
  @@map("notes")
}`;
  it('preserves mapped names and marks its single primary key', () => {
    const result = run(ktormAdapter, schema);
    expect(result.diagnostics).toEqual([]);
    expect(result.files[0]?.contents).toContain('int("note_id").primaryKey()');
    expect(result.files[0]?.contents).toContain('varchar("note_title")');
  });
  it('does not emit partial files for unsupported defaults, keys or dialects', () => {
    for (const [invalid, code] of [
      [schema.replace('String @map', 'String @default("x") @map'), 'KTORM_FIELD'],
      [schema.replace('Int @id', 'BigInt @id'), 'KTORM_MODEL'],
      [schema.replace('"sqlite"', '"postgresql"'), 'KTORM_PROVIDER'],
    ] as const) {
      const result = run(ktormAdapter, invalid);
      expect(result.files).toEqual([]);
      expect(result.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
    }
  });
});
