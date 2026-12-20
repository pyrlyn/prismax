import { describe, expect, it } from 'vitest';
import { generate } from '../../src/generate.js';
import { tortoiseAdapter } from '../../src/adapters/tortoise/index.js';

describe('Tortoise unsupported SQLite schema behavior', () => {
  it.each([
    ['id Int @id\n name String @default("x")', 'UNSUPPORTED_KEY_OR_DEFAULT'],
    ['team Int\n member Int\n @@id([team, member])', 'UNSUPPORTED_PRIMARY_KEY'],
    ['id Int @id\n title String\n @@index([title])', 'UNSUPPORTED_INDEX_OR_SCHEMA'],
  ])('does not emit partial output (%#)', (body, code) => {
    const result = generate('datasource db {\n provider = "sqlite"\n}\nmodel Item {\n ' + body + '\n}', tortoiseAdapter);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.files).toEqual([]);
    expect(result.value.diagnostics.map((item) => item.code)).toContain(code);
  });
});
