import { describe, expect, it } from 'vitest';
import { adapters } from '../src/adapters/index.js';
import { prisma8SqlToPsl } from '../src/prisma8.js';
import { generate, type IrForeignKeyRelation } from '../src/index.js';
import { irOf } from './adapters/helpers.js';

type Json = Record<string, unknown>;

const int = (nullable = false) => ({
  field: { type: { kind: 'scalar', codecId: 'pg/int4@1' }, nullable },
  column: { codecId: 'pg/int4@1', dataType: 'pg/int4', nullable },
});
const to = (model: string) => ({ model, namespace: 'public' });
const table = (columns: Json, rest: Json = {}) => ({ columns, primaryKey: { columns: ['id'] }, uniques: [], indexes: [], foreignKeys: [], ...rest });
const foreignKey = (column: string, rest: Json = {}) => ({
  source: { namespaceId: 'public', tableName: 'posts', columns: [column] },
  target: { namespaceId: 'public', tableName: 'User', columns: ['id'] },
  ...rest,
});

/** Two relations between the same models, as `prisma contract emit` 8.0.1 writes them. */
function contract() {
  return {
    formatVersion: 1,
    targetFamily: 'sql',
    target: 'postgres',
    roots: { User: to('User'), posts: to('Post') } as Json,
    domain: { namespaces: { public: { models: {
      User: {
        fields: { id: int().field },
        relations: {
          posts: { to: to('Post'), cardinality: '1:N', on: { localFields: ['id'], targetFields: ['authorId'] } },
          reviews: { to: to('Post'), cardinality: '1:N', on: { localFields: ['id'], targetFields: ['reviewerId'] } },
        } as Json,
        storage: { namespaceId: 'public', table: 'User', fields: { id: { column: 'id' } } },
      },
      Post: {
        fields: { id: int().field, authorId: int().field, reviewerId: int(true).field },
        relations: {
          author: { to: to('User'), cardinality: 'N:1', nullable: false, on: { localFields: ['authorId'], targetFields: ['id'] } },
          reviewer: { to: to('User'), cardinality: 'N:1', nullable: true, on: { localFields: ['reviewerId'], targetFields: ['id'] } },
        } as Json,
        storage: { namespaceId: 'public', table: 'posts',
          fields: { id: { column: 'id' }, authorId: { column: 'author_id' }, reviewerId: { column: 'reviewerId' } } },
      },
    } } } },
    storage: { namespaces: { public: { id: 'public', entries: { table: {
      User: table({ id: int().column }),
      posts: table({ id: int().column, author_id: int().column, reviewerId: int(true).column }, {
        foreignKeys: [
          foreignKey('reviewerId', { onDelete: 'setNull', onUpdate: 'cascade' }),
          foreignKey('author_id', { name: 'author_fk', index: { name: 'posts_author_id_idx_1' } }),
        ],
        indexes: [{ name: 'posts_author_id_idx_1', prefix: 'posts_author_id_idx', columns: ['author_id'], unique: false }],
      }),
    } } } } },
  };
}

type Contract = ReturnType<typeof contract>;
const posts = (c: Contract) => c.storage.namespaces.public.entries.table.posts as Json & { foreignKeys: Json[]; indexes: Json[] };
const psl = (edit: (c: Contract) => void = () => {}) => {
  const c = contract();
  edit(c);
  return prisma8SqlToPsl(c, 'sqlalchemy');
};

describe('Prisma 8 relations and indexes', () => {
  it('brings foreign keys with their actions and names to the IR', () => {
    const ir = irOf(psl());
    const relations = (ir.relations as IrForeignKeyRelation[]).map(({ kind, from, to: target, fields, references, onDelete, onUpdate, dbName }) =>
      ({ kind, from: `${from.model}.${from.field}`, to: `${target.model}.${target.field}`, fields, references, onDelete, onUpdate, dbName }));
    expect(relations).toHaveLength(2);
    expect(relations).toContainEqual({ kind: 'one-to-many', from: 'Post.reviewer', to: 'User.reviews', fields: ['reviewerId'],
      references: ['id'], onDelete: 'SetNull', onUpdate: 'Cascade', dbName: 'posts_reviewerId_fkey' });
    // Prisma 8 omits NO ACTION; the older defaults (Restrict and Cascade) must not replace it.
    expect(relations).toContainEqual({ kind: 'one-to-many', from: 'Post.author', to: 'User.posts', fields: ['authorId'],
      references: ['id'], onDelete: 'NoAction', onUpdate: 'NoAction', dbName: 'author_fk' });
  });

  it('brings secondary indexes to the IR under their contract name', () => {
    expect(irOf(psl()).models.find((m) => m.name === 'Post')?.indexes).toEqual([
      expect.objectContaining({ kind: 'normal', dbName: 'posts_author_id_idx_1', fields: ['authorId'] }),
    ]);
  });

  it.each<[string, (c: Contract) => void, RegExp]>([
    ['an index method', (c) => { posts(c).indexes[0]!['type'] = 'hash'; }, /unsupported property type/],
    ['a partial index', (c) => { posts(c).indexes[0]!['where'] = 'id > 1'; }, /unsupported property where/],
    ['a unique index', (c) => { posts(c).indexes[0]!['unique'] = true; }, /unsupported unique index/],
    ['a sort order', (c) => { posts(c).indexes[0]!['columns'] = [{ name: 'author_id', direction: 'desc' }]; }, /mapped columns without options/],
    ['an unmapped index column', (c) => { posts(c).indexes[0]!['columns'] = ['gone']; }, /mapped columns/],
    ['a missing supporting index', (c) => { posts(c).indexes = []; }, /unknown index/],
    ['an unknown action', (c) => { posts(c).foreignKeys[0]!['onDelete'] = 'toString'; }, /unsupported referential action/],
    ['an unknown foreign key property', (c) => { posts(c).foreignKeys[0]!['deferrable'] = true; }, /unsupported property deferrable/],
    ['another target table', (c) => { posts(c).foreignKeys[0]!['target'] = { namespaceId: 'public', tableName: 'gone', columns: ['id'] }; }, /inconsistent foreign key tables/],
    ['a relation declared on one side', (c) => { delete c.domain.namespaces.public.models.User.relations['posts']; }, /Declare both sides/],
    ['a relation without a foreign key', (c) => { posts(c).foreignKeys.pop(); }, /relations without a foreign key: posts/],
    ['a foreign key without a relation', (c) => { delete c.domain.namespaces.public.models.Post.relations['author']; }, /exactly one relation field/],
  ])('rejects %s', (_, edit, message) => {
    expect(() => psl(edit)).toThrow(message);
  });
});

describe('adapters without relations or indexes', () => {
  const sources = (['postgresql', 'sqlite'] as const).map((provider) => `datasource db {
  provider = "${provider}"
}
model Parent {
  id Int @id
  children Child[]
}
model Child {
  id Int @id
  parentId Int
  parent Parent @relation(fields: [parentId], references: [id])
}
model Item {
  id Int @id
  value Int
  @@index([value], map: "item_value_ix")
}
`);

  it.each(Object.entries(adapters))('%s generates them or reports them', (_, adapter) => {
    for (const source of sources) {
      const result = generate(source, adapter);
      if (!result.ok) throw result.error;
      const { files, diagnostics } = result.value;
      const code = files.map((file) => file.contents).join('\n');
      const refused = files.length === 0 && diagnostics.some((d) => d.severity === 'error');
      expect(refused || code.includes('item_value_ix') || diagnostics.some((d) => d.model === 'Item')).toBe(true);
      expect(refused || /joinable!|ForeignKey\(|edge\.To\(/.test(code) || diagnostics.some((d) => d.model === 'Child')).toBe(true);
    }
  });
});
