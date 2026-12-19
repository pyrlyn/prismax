import { describe, expect, it } from 'vitest';
import { generate } from '../../src/index.js';
import { mongoidAdapter } from '../../src/adapters/mongoid/index.js';

const source = `datasource db {
 provider = "mongodb"
}
model Member {
 id String @id @default(auto()) @map("_id") @db.ObjectId
 displayName String @map("display_name")
}`;
function render(s: string) {
  const result = generate(s, mongoidAdapter);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}
describe('Mongoid', () => {
  it('emits mapped Ruby attributes and preserves ObjectId generation', () => {
      const result = render(source);
      expect(result.diagnostics).toEqual([]);
      expect(result.files[0]?.contents).toContain('field :display_name, as: :field_displayName, type: String');
      expect(result.files[0]?.contents).toContain('automatic BSON ObjectId _id');
  });
  it('rejects unsupported scalar mappings rather than generating partial types', () => {
      const result = render(source.replace('displayName String', 'displayName Int'));
      expect(result.files).toEqual([]);
      expect(result.diagnostics).toContainEqual(expect.objectContaining({ code: 'MONGOID_FIELD' }));
  });
});
