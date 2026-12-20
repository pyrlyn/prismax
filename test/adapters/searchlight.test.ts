import { expect, it } from 'vitest';
import { generate } from '../../src/generate.js';
import { searchlightAdapter } from '../../src/adapters/searchlight/index.js';

it.each([
  ['id Int @id @default(autoincrement())\n note String?', 'UNSUPPORTED_FIELD'],
  ['a Int\n b Int\n @@id([a,b])', 'UNSUPPORTED_MODEL'],
  ['id Int @id @default(autoincrement()) @map("row_id")', 'UNSUPPORTED_PRIMARY_KEY'],
])('rejects unsupported schemas without partial output (%#)', (body, diagnostic) => {
  const result = generate('datasource db {\n provider = "sqlite"\n}\nmodel Item {\n ' + body + '\n}', searchlightAdapter);
  if (!result.ok) throw new Error(result.error.message);
  expect(result.value.files).toEqual([]);
  expect(result.value.diagnostics.map(d => d.code)).toContain(diagnostic);
});
