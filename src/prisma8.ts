import { prisma8MongoToPsl } from './prisma8-mongo.js';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execaSync } from 'execa';

type JsonObject = Readonly<Record<string, unknown>>;

function object(value: unknown, where: string): JsonObject {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid Prisma 8 contract: ' + where + ' must be an object.');
  }
  return value as JsonObject;
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') {
    throw new Error('Invalid Prisma 8 contract: missing ' + where + '.');
  }
  return value;
}

function identifier(value: unknown, where: string): string {
  const name = text(value, where);
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new Error('Unsupported Prisma identifier: ' + name);
  return name;
}

function list(value: unknown, where: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error('Invalid Prisma 8 contract: ' + where + ' must be an array.');
  return value;
}

const scalars: Readonly<Record<string, string>> = {
  'pg/int4@1': 'Int',
  'pg/int8@1': 'BigInt',
  'pg/float8@1': 'Float',
  'pg/bool@1': 'Boolean',
  'pg/text@1': 'String',
  'pg/uuid@1': 'String @db.Uuid',
  'pg/bytea@1': 'Bytes',
  'pg/jsonb@1': 'Json',
};

function fromContract(raw: unknown): string {
  const contract = object(raw, 'root');
  if (contract['formatVersion'] !== 1 || contract['targetFamily'] !== 'sql' || contract['target'] !== 'postgres') {
    throw new Error('Expected a Prisma 8 version-1 PostgreSQL contract.');
  }
  for (const key of ['execution', 'extensions'] as const) {
    const section = contract[key];
    if (section !== undefined && Object.keys(object(section, key)).length > 0) {
      throw new Error('Unsupported Prisma 8 contract section: ' + key + '.');
    }
  }
  const domain = object(object(contract['domain'], 'domain')['namespaces'], 'domain.namespaces');
  const storage = object(object(contract['storage'], 'storage')['namespaces'], 'storage.namespaces');
  if (Object.keys(domain).join(',') !== 'public' || Object.keys(storage).join(',') !== 'public') {
    throw new Error('The Prisma 8 bridge currently supports the public namespace only.');
  }
  const models = object(object(domain['public'], 'domain.public')['models'], 'models');
  const entries = object(object(storage['public'], 'storage.public')['entries'], 'entries');
  if (Object.keys(entries).join(',') !== 'table') throw new Error('Unsupported Prisma 8 storage entries.');
  const tables = object(entries['table'], 'tables');
  const roots = object(contract['roots'], 'roots');
  const seen = new Set<string>();
  const psl = ['datasource db {\n  provider = "postgresql"\n  schemas = ["public"]\n}'];
  for (const [modelName, modelValue] of Object.entries(models)) {
    const name = identifier(modelName, 'model name');
    const model = object(modelValue, name);
    if (Object.keys(object(model['relations'], 'relations')).length !== 0) {
      throw new Error(name + ': relations are not supported by the initial Prisma 8 bridge.');
    }
    const binding = object(model['storage'], 'model storage');
    const tableName = text(binding['table'], 'table name');
    const root = object(roots[tableName], 'model root');
    if (binding['namespaceId'] !== 'public' || root['namespace'] !== 'public' || root['model'] !== name || seen.has(tableName)) {
      throw new Error(name + ': unsupported or inconsistent model storage mapping.');
    }
    seen.add(tableName);
    const table = object(tables[tableName], tableName);
    for (const key of Object.keys(table)) {
      if (!['columns', 'primaryKey', 'foreignKeys', 'uniques', 'indexes'].includes(key)) {
        throw new Error(name + ': unsupported storage property ' + key + '.');
      }
    }
    if (list(table['foreignKeys'], 'foreignKeys').length || list(table['indexes'], 'indexes').length) {
      throw new Error(name + ': foreign keys and secondary indexes are not supported by the initial Prisma 8 bridge.');
    }
    const columns = object(table['columns'], 'columns');
    const fields = object(model['fields'], 'fields');
    const fieldBindings = object(binding['fields'], 'field bindings');
    if (Object.keys(fields).length !== Object.keys(fieldBindings).length) {
      throw new Error(name + ': unmapped model fields.');
    }
    const names = new Map<string, string>();
    const lines: string[] = [];
    for (const [fieldName, fieldValue] of Object.entries(fields)) {
      const field = object(fieldValue, fieldName);
      const columnName = text(object(fieldBindings[fieldName], 'field binding')['column'], 'column name');
      const column = object(columns[columnName], 'column');
      if (Object.keys(column).some((key) => !['codecId', 'dataType', 'nullable', 'default'].includes(key))) {
        throw new Error(name + '.' + fieldName + ': unsupported physical column properties.');
      }
      if (names.has(columnName)) throw new Error(name + ': duplicate column mapping.');
      names.set(columnName, identifier(fieldName, 'field name'));
      const type = object(field['type'], 'field type');
      const codec = text(type['codecId'], 'codecId');
      const typeSpec = Object.hasOwn(scalars, codec) ? scalars[codec] : undefined;
      if (type['kind'] !== 'scalar' || typeSpec === undefined || codec !== column['codecId'] || codec.split('@')[0] !== column['dataType'] || typeof field['nullable'] !== 'boolean' || column['nullable'] !== field['nullable']) {
        throw new Error(name + '.' + fieldName + ': unsupported or inconsistent Prisma 8 field codec ' + codec + '.');
      }
      const [scalar, nativeType] = typeSpec.split(' ');
      const parts = [fieldName, scalar + (field['nullable'] ? '?' : '')];
      if (column['default'] !== undefined) {
        const value = object(column['default'], 'column default');
        if (value['kind'] !== 'function' || value['expression'] !== 'autoincrement()') {
          throw new Error(name + '.' + fieldName + ': unsupported Prisma 8 default.');
        }
        parts.push('@default(autoincrement())');
      }
      if (columnName !== fieldName) parts.push('@map(' + JSON.stringify(columnName) + ')');
      if (nativeType !== undefined) parts.push(nativeType);
      lines.push('  ' + parts.join(' '));
    }
    if (names.size !== Object.keys(columns).length) throw new Error(name + ': unmapped storage columns.');

    const constraint = (value: unknown, attribute: 'id' | 'unique'): string => {
      const entry = object(value, attribute);
      for (const key of Object.keys(entry)) {
        if (key !== 'columns' && key !== 'name') throw new Error(name + ': unsupported constraint property ' + key + '.');
      }
      const fields = list(entry['columns'], 'constraint columns').map((column) => {
        const field = names.get(text(column, 'constraint column'));
        if (field === undefined) throw new Error(name + ': constraint refers to an unmapped column.');
        return field;
      });
      if (fields.length === 0) throw new Error(name + ': empty constraint.');
      const mapped = entry['name'] === undefined ? '' : ', map: ' + JSON.stringify(text(entry['name'], 'constraint name'));
      return '  @@' + attribute + '([' + fields.join(', ') + ']' + mapped + ')';
    };
    lines.push(constraint(table['primaryKey'], 'id'));
    for (const unique of list(table['uniques'], 'uniques')) lines.push(constraint(unique, 'unique'));
    if (tableName !== name) lines.push('  @@map(' + JSON.stringify(tableName) + ')');
    lines.push('  @@schema("public")');
    psl.push('model ' + name + ' {\n' + lines.join('\n') + '\n}');
  }
  if (seen.size === 0 || seen.size !== Object.keys(tables).length || seen.size !== Object.keys(roots).length) {
    throw new Error('The Prisma 8 contract has no mapped models or contains unmapped tables.');
  }
  return psl.join('\n\n') + '\n';
}

/** Emit with the project-local Prisma CLI and use its output as the schema source. */
export function loadPrisma8Schema(configPath: string, cwd: string): string {
  const require = createRequire(join(dirname(configPath), '__prismax_resolve__.cjs'));
  let manifestPath: string;
  try {
    manifestPath = require.resolve('prisma/package.json');
  } catch {
    throw new Error('Install Prisma 8 in the project that owns the Prisma config.');
  }
  const manifest = object(JSON.parse(readFileSync(manifestPath, 'utf8')), 'Prisma package');
  if (!text(manifest['version'], 'Prisma version').startsWith('8.')) {
    throw new Error('The --config mode requires a project-local Prisma CLI version 8.');
  }
  const cli = resolve(dirname(manifestPath), text(object(manifest['bin'], 'Prisma bins')['prisma'], 'Prisma CLI'));
  const workspace = mkdtempSync(join(tmpdir(), 'prismax-contract-'));
  try {
    const result = execaSync(process.execPath, [cli, 'contract', 'emit', '--config', configPath, '--output-path', workspace, '--json'], {
      cwd,
      timeout: 60_000,
      reject: false,
      env: { DO_NOT_TRACK: '1', PRISMA_DISABLE_TELEMETRY: '1' },
    });
    if (result.failed) {
      throw new Error('Prisma 8 contract emit failed: ' + (result.stdout || result.stderr || 'no diagnostic was returned'));
    }
    const response = object(JSON.parse(result.stdout), 'Prisma CLI result');
    if (response['ok'] !== true || response['commandId'] !== 'contract.emit') {
      throw new Error('Prisma CLI did not confirm contract emission.');
    }
    const emitted: unknown = JSON.parse(readFileSync(join(workspace, 'contract.json'), 'utf8'));
    const envelope = object(emitted, 'root');
    return envelope['targetFamily'] === 'mongo' ? prisma8MongoToPsl(emitted) : fromContract(emitted);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}
