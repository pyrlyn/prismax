import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = join(root, 'test/e2e-fixtures/postgresql/coverage.config.ts');
const negative = join(root, 'test/e2e-fixtures/negative/prisma8-postgresql');
const cli = join(root, 'dist/cli.js');
const packagePath = createRequire(config).resolve('prisma/package.json');
const manifest = JSON.parse(readFileSync(packagePath, 'utf8'));
assert.match(manifest.version, /^8\./);
const prisma = join(dirname(packagePath), manifest.bin.prisma);
const work = mkdtempSync(join(tmpdir(), 'prismax-prisma8-coverage-'));

function run(file, args, source) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd: root,
    env: { ...process.env, PRISMAX_COVERAGE_CONTRACT: source, DO_NOT_TRACK: '1', PRISMA_DISABLE_TELEMETRY: '1' },
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return result;
}

function emit(label, source, diagnostics = []) {
  const output = join(work, label + '-contract');
  const result = run(prisma, ['contract', 'emit', '--config', config, '--output-path', output, '--json'], source);
  const reply = JSON.parse(result.stdout);
  assert.equal(reply.commandId, 'contract.emit');
  const file = join(output, 'contract.json');
  if (diagnostics.length) {
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.equal(reply.ok, false);
    assert.equal(reply.error.code, 'CONTRACT.SOURCE_LOAD_FAILED');
    for (const [code, message] of diagnostics) {
      assert.ok(reply.error.meta.diagnostics.some((entry) => entry.code === code && message.test(entry.message)),
        `Missing ${code} in ${label}: ${result.stdout}`);
    }
    assert.equal(existsSync(file), false);
    return;
  }
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(reply.ok, true);
  const contract = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(contract.formatVersion, 1);
  assert.equal(contract.target, 'postgres');
  return contract;
}

function generate(label, source, adapter, diagnostic) {
  const out = join(work, label + '-' + adapter);
  const result = run(cli, ['generate', '--config', config, '--generator', adapter, '--out', out], source);
  if (diagnostic !== undefined) {
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, diagnostic);
    assert.equal(existsSync(out), false);
  } else {
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
  return out;
}

function entries(contract) {
  return contract.storage.namespaces.public.entries;
}

try {
  const source = join(root, 'test/e2e-fixtures/postgresql/prisma8-supported.prisma');
  const { table } = entries(emit('supported', source));
  assert.deepEqual(Object.keys(table).sort(), ['Item', 'scalars']);
  assert.equal(table.scalars.columns.payload.codecId, 'pg/jsonb@1');
  assert.equal(table.scalars.columns.blob.nullable, true);
  const diesel = generate('supported', source, 'diesel');
  const sqlalchemy = generate('supported', source, 'sqlalchemy');
  const rust = readFileSync(join(diesel, 'schema.rs'), 'utf8');
  assert.match(rust, /sql_name = "scalar_id"/);
  assert.match(rust, /public\.item \(owner, sequence\)/);
  const py = readFileSync(join(sqlalchemy, 'models.py'), 'utf8');
  assert.match(py, /PrimaryKeyConstraint\("owner", "sequence"/);
  assert.match(py, /UniqueConstraint\("owner", "value"/);
  assert.match(py, /"schema": "public"/);

  const bridgeLimits = [
    ['array', /unsupported storage property checks/],
    ['enum', /Unsupported Prisma 8 storage entries/],
    ['index', /foreign keys and secondary indexes are not supported/],
    ['json', /unsupported or inconsistent Prisma 8 field codec pg\/json@1/],
    ['literal', /unsupported Prisma 8 default/],
    ['relation', /relations are not supported/],
    ['varchar', /unsupported physical column properties/],
  ];
  for (const [label, diagnostic] of bridgeLimits) {
    const source = join(negative, label + '.prisma');
    emit(label, source); // Source-valid under the official CLI; Prismax rejects instead of losing meaning.
    generate(label, source, 'sqlalchemy', diagnostic);
  }

  emit('legacy', join(root, 'test/e2e-fixtures/postgresql/comprehensive.prisma'), [
    ['PSL_NO_OPTED_IN_SCHEMA_FILES', /directive/],
  ]);
  emit('legacy-attributes', join(negative, 'legacy-attributes.prisma'), [
    ['PSL_UNSUPPORTED_FIELD_ATTRIBUTE', /@db\.VarChar/],
    ['PSL_UNSUPPORTED_FIELD_ATTRIBUTE', /@updatedAt/],
    ['PSL_UNSUPPORTED_MODEL_ATTRIBUTE', /@@schema/],
  ]);
  emit('view', join(negative, 'view.prisma'), [
    ['PSL_UNSUPPORTED_TOP_LEVEL_BLOCK', /view/],
  ]);
  console.log(`Official Prisma 8 PostgreSQL scope: scalar and compound generation, ${bridgeLimits.length} source-valid bridge rejections, and three official source gates verified.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
