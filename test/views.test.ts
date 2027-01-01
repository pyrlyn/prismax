import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adapters } from '../src/adapters/index.js';
import { buildIr, generate, parseSchema, parseSchemaFiles, skipViews, type Adapter } from '../src/index.js';
import { expectError, expectOk } from './helpers.js';

const source = readFileSync(new URL('fixtures/views.prisma', import.meta.url), 'utf8');
const ir = buildIr(expectOk(parseSchema(source)));
const VIEWS = ['UserStats', 'UserDay', 'Region', 'Total', 'Hidden'];

describe('views', () => {
  it('are marked in the AST and the IR', () => {
    const ast = expectOk(parseSchema(source));
    expect(ast.models.filter((m) => m.isView).map((m) => m.name)).toEqual(VIEWS);
    expect(ir.models.filter((m) => m.isView).map((m) => m.name)).toEqual(VIEWS);
    expect(ir.models.find((m) => m.name === 'UserStats')).toMatchObject({
      dbName: 'user_stats', documentation: 'Totals per user.', primaryKey: null, uniques: [{ fields: ['userId'] }],
    });
  });

  it('are marked in multi-file schemas', () => {
    const at = source.indexOf('/// Totals');
    const files = [{ path: 'a.prisma', source: source.slice(0, at) }, { path: 'views/b.prisma', source: source.slice(at) }];
    expect(expectOk(parseSchemaFiles(files)).models.filter((m) => m.isView).map((m) => m.name)).toEqual(VIEWS);
  });

  it('need the preview feature, as in Prisma', () => {
    const error = expectError(parseSchema(source.replace('"views"', '')));
    expect(error.message).toContain('`views` preview feature');
  });

  it('can be removed from the IR with everything that refers to them', () => {
    const result = skipViews(ir, 'no views');
    expect(result.diagnostics).toEqual(VIEWS.map((model) => ({ severity: 'warning', code: 'SKIPPED_VIEW', message: 'no views', model })));
    expect(result.ir.relations).toEqual([]);
    expect(result.ir.models.map((m) => [m.name, m.fields.map((f) => f.name)])).toEqual([['User', ['id', 'email', 'regionId']]]);
    // The column stays; it no longer backs a relation.
    expect(ir.models[0]!.fields.find((f) => f.name === 'regionId')).toMatchObject({ isForeignKey: true });
    expect(result.ir.models[0]!.fields.find((f) => f.name === 'regionId')).toMatchObject({ isForeignKey: false });
    expect(skipViews(result.ir, 'no views')).toEqual({ ir: result.ir, diagnostics: [] });
  });

  it('keep the foreign keys between models when they are removed', () => {
    const schema = source.replace('  days     UserDay[]', '  days     UserDay[]\n  parentId Int?\n  parent   User?  @relation("Tree", fields: [parentId], references: [id])\n  nodes    User[] @relation("Tree")');
    const result = skipViews(buildIr(expectOk(parseSchema(schema))), 'no views');
    expect(result.ir.relations.map((r) => r.name)).toEqual(['Tree']);
    expect(result.ir.models[0]!.fields.find((f) => f.name === 'parentId')).toMatchObject({ isForeignKey: true });
  });

  it('never reach an adapter that does not support them', () => {
    const seen: string[][] = [];
    const adapter: Adapter = { name: 'custom', generate: (input) => (seen.push(input.models.map((m) => m.name)), { files: [], diagnostics: [] }) };
    expect(expectOk(generate(source, adapter)).diagnostics.map((d) => d.model)).toEqual(VIEWS);
    expect(expectOk(generate(source, { ...adapter, supportsViews: true })).diagnostics).toEqual([]);
    expect(seen).toEqual([['User'], ['User', ...VIEWS]]);
  });

  it.each(Object.entries(adapters))('%s generates each view or reports it', (_, adapter) => {
    for (const provider of ['postgresql', 'sqlite'] as const) {
      const text = source.replace('"postgresql"', `"${provider}"`).replace(' @db.Date', '');
      const { files, diagnostics } = expectOk(generate(text, adapter));
      for (const view of VIEWS) {
        expect(diagnostics.some((d) => d.model === view && ['VIEW', 'SKIPPED_VIEW', 'IGNORED_MODEL'].includes(d.code)), view).toBe(true);
      }
      if (!adapter.supportsViews) expect(files.map((f) => f.contents).join('\n')).not.toMatch(/user_stats|user_days/);
    }
  });
});
