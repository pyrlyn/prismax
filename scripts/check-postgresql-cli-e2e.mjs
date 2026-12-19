import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getDmmf, parseSchema } from '../dist/index.js';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const schema = fileURLToPath(new URL('../test/e2e-fixtures/postgresql/comprehensive.prisma', import.meta.url));
const invalid = fileURLToPath(new URL('../test/e2e-fixtures/negative/postgresql-unknown-type.prisma', import.meta.url));
const source = readFileSync(schema, 'utf8');

function expectSuccess(result) {
  assert.ok(result.ok, result.ok ? undefined : result.error.message);
  return result.value;
}

const ast = expectSuccess(parseSchema(source));
assert.deepEqual(ast.datasources[0].schemas, ['app', 'audit']);
assert.equal(ast.models.length, 13); // 12 models plus the preview view in the legacy DMMF.
assert.deepEqual(ast.enums.find(({ name }) => name === 'PublicationState')?.values, [
  { name: 'DRAFT', dbName: 'draft' },
  { name: 'PUBLISHED', dbName: 'public' },
  { name: 'ARCHIVED', dbName: 'archived' },
]);

function model(name) {
  const result = ast.models.find((m) => m.name === name);
  assert.ok(result, `Missing model: ${name}`);
  return result;
}

function index(modelName, dbName, type, fields) {
  const result = model(modelName).indexes.find((i) => i.dbName === dbName);
  assert.ok(result, `Missing index: ${dbName}`);
  assert.equal(result.type, type);
  assert.deepEqual(result.fields, fields);
}

function field(modelName, fieldName) {
  const result = model(modelName).fields.find((f) => f.name === fieldName);
  assert.ok(result, `Missing field: ${modelName}.${fieldName}`);
  return result;
}

assert.deepEqual(field('Account', 'id').default, { kind: 'function', name: 'uuid', args: [7] });
assert.deepEqual(field('Account', 'enabled').default, { kind: 'literal', value: true });
assert.equal(field('Account', 'legacyCode').isIgnored, true);
assert.equal(field('Account', 'changedAt').isUpdatedAt, true);
assert.equal(field('Post', 'states').isList, true);
assert.equal(field('Post', 'states').kind, 'enum');
assert.deepEqual(field('Post', 'scores').default, { kind: 'literal', value: [1, 2] });
assert.deepEqual(field('NativeProbe', 'precise').nativeType, { name: 'Decimal', args: ['24', '8'] });
assert.equal(field('NativeProbe', 'rawDoc').dbName, 'raw_doc');
assert.equal(model('Contact').primaryKey, null);
assert.equal(model('AccountSummary').primaryKey, null);
assert.equal(model('AccountSummary').dbName, 'account_summary');
assert.equal(field('AccountSummary', 'postCount').dbName, 'post_count');
assert.equal(model('AuditRow').schema, 'audit');

index('Tenant', 'tenant_slug_uq', 'unique', ['slug']);
index('Membership', 'membership_pk', 'id', ['tenantId', 'accountId']);
index('Membership', 'membership_tenant_handle_uq', 'unique', ['tenantId', 'handle']);
index('Post', 'post_state_idx', 'normal', ['state']);
index('Post', 'post_author_published_idx', 'normal', ['authorId', 'publishedAt']);
index('Post', 'post_metadata_gin', 'normal', ['metadata']);
const engineIndexes = expectSuccess(getDmmf(source)).datamodel.indexes;
const gin = engineIndexes.find((entry) => entry.dbName === 'post_metadata_gin');
assert.equal(gin?.algorithm, 'Gin');
assert.equal(gin?.fields[0]?.operatorClass, 'JsonbPathOps');
const ordered = engineIndexes.find((entry) => entry.dbName === 'post_author_published_idx');
assert.equal(ordered?.fields[1]?.sortOrder, 'desc');
assert.equal(model('AuditRow').isIgnored, true);
assert.equal(model('NativeProbe').fields.find((field) => field.name === 'position')?.kind, 'unsupported');
assert.equal(ast.relations.find((relation) => relation.name === 'PostTags')?.kind, 'many-to-many');
assert.equal(ast.relations.find((relation) => relation.name === 'Thread')?.isSelfRelation, true);
assert.equal(ast.relations.find((relation) => relation.foreignKey?.dbName === 'profile_account_fk')?.kind, 'one-to-one');
assert.deepEqual(
  ast.relations.find((relation) => relation.foreignKey?.dbName === 'token_member_fk')?.foreignKey?.fields,
  ['tenantId', 'accountId'],
);
assert.equal(ast.relations.find((relation) => relation.foreignKey?.dbName === 'token_member_fk')?.foreignKey?.onDelete, 'Cascade');
assert.equal(field('Post', 'reviewer').onDelete, 'SetNull');

const work = mkdtempSync(join(tmpdir(), 'prismax-postgresql-e2e-'));
function run(adapter, schemaPath, ...args) {
  const result = spawnSync(process.execPath, [cli, 'generate', '--adapter', adapter, '--schema', schemaPath, ...args], {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, NODE_USE_ENV_PROXY: '0' },
    timeout: 30_000,
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return result;
}

try {
  const outputs = {
    diesel: ['models.rs', 'schema.rs'],
    sqlalchemy: ['models.py'],
  };
  const generated = {};

  for (const [adapter, names] of Object.entries(outputs)) {
    const out = join(work, adapter);
    const result = run(adapter, schema, '--out', out);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /warning\[UNSUPPORTED_FIELD\] NativeProbe\.position:.*geo_position/);
    assert.doesNotMatch(result.stderr, /^error(?:\[|:)/m);
    assert.deepEqual(readdirSync(out).sort(), names);

    const dry = run(adapter, schema, '--out', join(work, 'dry-run'), '--dry-run');
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(dry.stderr, result.stderr);
    assert.equal(existsSync(join(work, 'dry-run')), false);
    generated[adapter] = Object.fromEntries(names.map((name) => {
      const contents = readFileSync(join(out, name), 'utf8');
      const comment = adapter === 'diesel' ? '//' : '#';
      assert.ok(contents.startsWith(`${comment} @generated by prisma-x (${adapter} adapter). Do not edit by hand.\n`));
      assert.ok(dry.stdout.includes(`==> ${name} <==\n${contents}\n`), `Dry run for ${name} differs from written file`);
      return [name, contents];
    }));
  }

  const rust = generated.diesel['schema.rs'];
  assert.ok(rust.includes('app.membership (tenant_id, account_id)'));
  assert.ok(rust.includes('#[sql_name = "_PostTags"]'));
  assert.ok(rust.includes('legacy_code'));
  assert.ok(rust.includes('app.account_summary (id)'));
  assert.ok(!rust.includes('geo_position'));
  const py = generated.sqlalchemy['models.py'];
  assert.ok(py.includes('sa.Index("post_state_idx", "state")'));
  assert.ok(py.includes('sa.Index("post_author_published_idx", "author_id", "published_at")'));
  assert.ok(py.includes('sa.UniqueConstraint("tenant_id", "handle", name="membership_tenant_handle_uq")'));
  assert.ok(py.includes('sa.PrimaryKeyConstraint("tenant_id", "account_id", name="membership_pk")'));
  assert.ok(py.includes('name="token_member_fk"'));
  assert.ok(py.includes('__tablename__ = "account_summary"'));
  assert.ok(!py.includes('geo_position'));

  // Verify the real process reports source-located errors instead of writing partial output.
  const rejectedDir = join(work, 'rejected');
  const rejected = run('sqlalchemy', invalid, '--out', rejectedDir);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.equal(rejected.stdout, '');
  assert.match(rejected.stderr, /postgresql-unknown-type\.prisma:\d+:\d+: error:.*UnrecognizedType/);
  assert.equal(existsSync(rejectedDir), false);
  console.log('PostgreSQL fixture: 12 models plus a preview view, index and relation contracts, Diesel and SQLAlchemy outputs, dry-run, and invalid input verified.');
} finally {
  rmSync(work, { recursive: true, force: true });
}
