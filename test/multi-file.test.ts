import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sqlalchemyAdapter } from '../src/adapters/sqlalchemy/index.js';
import { runCli } from '../src/cli.js';
import {
  generate,
  generateFromFiles,
  getDmmfFromFiles,
  parseSchema,
  parseSchemaFiles,
  validateSchemaFiles,
  type SchemaFile,
} from '../src/index.js';
import { expectError, expectOk } from './helpers.js';

const settings = `datasource catalog {
  provider = "postgresql"
}
model User {
  id Int @id
  posts Post[]
}
`;
const post = `// This line is at the boundary of this file.
model Post {
  id Int @id
  authorId Int
  author User @relation(fields: [authorId], references: [id], map: "fk_post_author")
  legacy String? @ignore @catalog.VarChar(80)
}
`;
const files = [
  { path: 'schema.prisma', source: settings },
  { path: 'nested/post.prisma', source: post },
] as const;

describe('multi-file Prisma schema', () => {
  it('resolves real cross-file relations and preserves source-recovered metadata', () => {
    expect(validateSchemaFiles(files)).toEqual({ ok: true, value: undefined, warnings: [] });
    const ast = expectOk(parseSchemaFiles(files));
    expect(ast).toEqual(expectOk(parseSchema(settings + post)));
    expect(ast.models.map((model) => model.name)).toEqual(['User', 'Post']);
    expect(ast.models[1]?.fields.find((field) => field.name === 'legacy')).toMatchObject({
      isIgnored: true,
      nativeType: { name: 'VarChar', args: ['80'] },
    });
    expect(ast.relations).toHaveLength(1);
    expect(expectOk(getDmmfFromFiles(files)).datamodel.models.map((model) => model.name)).toEqual(['User', 'Post']);
    expect(expectOk(generateFromFiles(files, sqlalchemyAdapter))).toEqual(expectOk(generate(settings + post, sqlalchemyAdapter)));
  });

  it('maps offsets and line positions against each named document', () => {
    const invalid = [
      { path: 'one.prisma', source: 'model One {\n  id Int @id\n  bad MissingOne\n}\n' },
      { path: 'more/two.prisma', source: '// ж🙂\n\nmodel Two {\n  id Int @id\n  bad MissingTwo\n}\n' },
    ];
    const e = expectError(parseSchemaFiles(invalid));
    expect(e.code).toBe('VALIDATION_FAILED');
    expect(e.engineCode).toBe('P1012');
    expect(e.spans).toHaveLength(2);
    for (const [idx, file] of invalid.entries()) {
      const span = e.spans.find((d) => d.fileName === file.path)!;
      expect(file.source.slice(span.start, span.end)).toBe(idx === 0 ? 'MissingOne' : 'MissingTwo');
      expect(span.startPosition).toEqual({ line: idx === 0 ? 3 : 5, column: 7 });
    }
  });

  it('rejects missing, duplicate, malformed and outside file names before invoking Prisma', () => {
    for (const bad of [
      [],
      [files[0], files[0]],
      [{ path: '../outside.prisma', source: '' }],
      [{ path: '/absolute.prisma', source: '' }],
      [{ path: 'C:\\outside.prisma', source: '' }],
      [{ path: 'nested//post.prisma', source: '' }],
      [{ path: 'bad.prisma', source: 22 }],
      [null],
    ]) {
      expect(expectError(parseSchemaFiles(bad as unknown as readonly SchemaFile[])).code).toBe('INVALID_INPUT');
    }
  });

  it('fails on an empty schema directory without creating output', () => {
    const root = mkdtempSync(join(tmpdir(), 'prismax-empty-schema-'));
    try {
      mkdirSync(join(root, 'parts'));
      writeFileSync(join(root, 'parts', 'README.md'), 'not a Prisma schema');
      const run = cli(root, 'parts', '--out', 'out');
      expect(run).toMatchObject({ code: 1, stdout: '', stderr: expect.stringContaining('no .prisma files found') });
      expect(existsSync(join(root, 'out'))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('walks nested schema files in sorted order, skips other files, and reports file-local errors', () => {
    const root = mkdtempSync(join(tmpdir(), 'prismax-schema-parts-'));
    try {
      const directory = join(root, 'parts');
      mkdirSync(join(directory, 'z-nested'), { recursive: true });
      writeFileSync(join(directory, 'z-nested', 'post.prisma'), post);
      writeFileSync(join(directory, 'a-schema.prisma'), settings);
      writeFileSync(join(directory, 'NOT-SCHEMA.md'), 'not schema');
      if (process.platform !== 'win32') {
        writeFileSync(join(root, 'outside.prisma'), 'must not be read');
        symlinkSync(join(root, 'outside.prisma'), join(directory, 'z-nested', 'outside.prisma'));
      }

      const run = cli(root, 'parts');
      expect(run).toMatchObject({ code: 0, stderr: '' });
      expect(run.stdout).toContain('class User(Base):');
      expect(run.stdout).toContain('class Post(Base):');
      expect(run.stdout.indexOf('class User(Base):')).toBeLessThan(run.stdout.indexOf('class Post(Base):'));

      writeFileSync(join(directory, 'z-nested', 'post.prisma'), post.replace('String?', 'Missing?'));
      const bad = cli(root, directory);
      expect(bad).toMatchObject({ code: 1, stdout: '', stderr: expect.stringContaining(join('z-nested', 'post.prisma') + ':6:10: error:') });
      expect(bad.stderr).not.toContain(root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

function cli(cwd: string, schema: string, ...output: string[]) {
  let stdout = '';
  let stderr = '';
  const code = runCli(['generate', '--adapter', 'sqlalchemy', '--schema', schema, ...(output.length === 0 ? ['--dry-run'] : output)], {
    cwd,
    stdout: (chunk) => (stdout += chunk),
    stderr: (chunk) => (stderr += chunk),
  });
  return { code, stdout, stderr };
}
