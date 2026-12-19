/** Translate a narrow, validated subset of the official Prisma 8 contract. */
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

// SQLite BigInt and Int share a physical type but not the application mapping.
const sqliteScalars: Readonly<Record<string, readonly [string, string]>> = {
  'sqlite/integer@1': ['Int', 'sqlite/integer'],
  'sqlite/bigint@1': ['BigInt', 'sqlite/integer'],
  'sqlite/real@1': ['Float', 'sqlite/real'],
  'sqlite/boolean@1': ['Boolean', 'sqlite/boolean'],
  'sqlite/text@1': ['String', 'sqlite/text'],
  'sqlite/blob@1': ['Bytes', 'sqlite/blob'],
};

function mysqlScalar(type: JsonObject, column: JsonObject, codec: string): string | undefined {
  const physical = column['dataType'];
  if (type['typeParams'] === undefined && column['typeParams'] === undefined) {
    if (codec === 'mysql/int@1' && physical === 'mysql/int') return 'Int';
    if (codec === 'mysql/json@1' && physical === 'mysql/json') return 'Json';
  }
  if (codec === 'sql/varchar@1' && physical === 'mysql/varchar') {
    const logical = object(type['typeParams'], 'field type parameters');
    const stored = object(column['typeParams'], 'column type parameters');
    const length = logical['length'];
    if (Object.keys(logical).join(',') === 'length' && Object.keys(stored).join(',') === 'length'
      && typeof length === 'number' && Number.isInteger(length) && length > 0 && length <= 16383
      && stored['length'] === length) {
      return 'String @db.VarChar(' + length + ')';
    }
  }
  return undefined;
}

function fromContract(raw: unknown, adapter: string): string {
  const contract = object(raw, 'root');
  const sqlite = contract['target'] === 'sqlite';
  const mysql = contract['target'] === 'mysql';
  if (contract['formatVersion'] !== 1 || contract['targetFamily'] !== 'sql'
      || (!sqlite && !mysql && contract['target'] !== 'postgres')) {
    throw new Error('Expected a Prisma 8 version-1 PostgreSQL, SQLite or MySQL contract.');
  }
  if (mysql && adapter !== 'sqlalchemy') {
    throw new Error('Prisma 8 MySQL currently supports only the SQLAlchemy adapter.');
  }
  const unbound = sqlite || mysql;
  const targetName = mysql ? 'MySQL' : 'SQLite';
  const namespace = unbound ? 'unbound' : 'public';
  for (const key of ['execution', 'extensions'] as const) {
    const section = contract[key];
    if (section !== undefined && Object.keys(object(section, key)).length > 0) {
      throw new Error('Unsupported Prisma 8 contract section: ' + key + '.');
    }
  }
  const domain = object(object(contract['domain'], 'domain')['namespaces'], 'domain.namespaces');
  const storage = object(object(contract['storage'], 'storage')['namespaces'], 'storage.namespaces');
  if (Object.keys(domain).join(',') !== namespace || Object.keys(storage).join(',') !== namespace) {
    throw new Error('The Prisma 8 bridge currently requires the ' + namespace + ' namespace.');
  }
  const domainNamespace = object(domain[namespace], 'domain.' + namespace);
  const storageNamespace = object(storage[namespace], 'storage.' + namespace);
  if (unbound && (Object.keys(domainNamespace).some((key) => key !== 'models')
    || storageNamespace['id'] !== namespace
    || Object.keys(storageNamespace).some((key) => key !== 'id' && key !== 'entries'))) {
    throw new Error('Unsupported ' + targetName + ' namespace properties.');
  }
  const models = object(domainNamespace['models'], 'models');
  const entries = object(storageNamespace['entries'], 'entries');
  if (Object.keys(entries).join(',') !== 'table') throw new Error('Unsupported Prisma 8 storage entries.');
  const tables = object(entries['table'], 'tables');
  const roots = object(contract['roots'], 'roots');
  const seen = new Set<string>();
  const psl = [unbound
    ? 'datasource db {\n  provider = "' + (mysql ? 'mysql' : 'sqlite') + '"\n}'
    : 'datasource db {\n  provider = "postgresql"\n  schemas = ["public"]\n}'];
  for (const [modelName, modelValue] of Object.entries(models)) {
    const name = identifier(modelName, 'model name');
    const model = object(modelValue, name);
    if (Object.keys(object(model['relations'], 'relations')).length !== 0) {
      throw new Error(name + ': relations are not supported by the initial Prisma 8 bridge.');
    }
    const binding = object(model['storage'], 'model storage');
    const tableName = text(binding['table'], 'table name');
    const root = object(roots[tableName], 'model root');
    if (unbound && (Object.keys(model).some((key) => !['fields', 'relations', 'storage'].includes(key))
      || Object.keys(binding).some((key) => !['fields', 'namespaceId', 'table'].includes(key))
      || Object.keys(root).some((key) => key !== 'model' && key !== 'namespace'))) {
      throw new Error(name + ': unsupported ' + targetName + ' model or binding properties.');
    }
    if (binding['namespaceId'] !== namespace || root['namespace'] !== namespace || root['model'] !== name || seen.has(tableName)) {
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
      const fieldBinding = object(fieldBindings[fieldName], 'field binding');
      if (unbound && (Object.keys(fieldBinding).some((key) => key !== 'column')
        || Object.keys(field).some((key) => key !== 'type' && key !== 'nullable'))) {
        throw new Error(name + '.' + fieldName + ': unsupported ' + targetName + ' field or binding properties.');
      }
      const columnName = text(fieldBinding['column'], 'column name');
      const column = object(columns[columnName], 'column');
      if (Object.keys(column).some((key) => !['codecId', 'dataType', 'nullable', 'default'].includes(key)
        && (!mysql || key !== 'typeParams'))) {
        throw new Error(name + '.' + fieldName + ': unsupported physical column properties.');
      }
      if (names.has(columnName)) throw new Error(name + ': duplicate column mapping.');
      names.set(columnName, identifier(fieldName, 'field name'));
      const type = object(field['type'], 'field type');
      const codec = text(type['codecId'], 'codecId');
      const sqliteSpec = sqlite && Object.hasOwn(sqliteScalars, codec) ? sqliteScalars[codec] : undefined;
      const typeSpec = mysql ? mysqlScalar(type, column, codec)
        : sqlite ? sqliteSpec?.[0] : Object.hasOwn(scalars, codec) ? scalars[codec] : undefined;
      const dataType = sqlite ? sqliteSpec?.[1] : codec.split('@')[0];
      if ((unbound && Object.keys(type).some((key) => key !== 'kind' && key !== 'codecId' && (!mysql || key !== 'typeParams')))
        || type['kind'] !== 'scalar' || typeSpec === undefined || codec !== column['codecId']
        || (!mysql && dataType !== column['dataType']) || typeof field['nullable'] !== 'boolean' || column['nullable'] !== field['nullable']) {
        throw new Error(name + '.' + fieldName + ': unsupported or inconsistent Prisma 8 field codec ' + codec + '.');
      }
      const [scalar, nativeType] = typeSpec.split(' ');
      const parts = [fieldName, scalar + (field['nullable'] ? '?' : '')];
      if (column['default'] !== undefined) {
        const value = object(column['default'], 'column default');
        if ((unbound && Object.keys(value).some((key) => key !== 'kind' && key !== 'expression'))
          || value['kind'] !== 'function' || value['expression'] !== 'autoincrement()') {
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
    if (!unbound) lines.push('  @@schema("public")');
    psl.push('model ' + name + ' {\n' + lines.join('\n') + '\n}');
  }
  if (seen.size === 0 || seen.size !== Object.keys(tables).length || seen.size !== Object.keys(roots).length) {
    throw new Error('The Prisma 8 contract has no mapped models or contains unmapped tables.');
  }
  return psl.join('\n\n') + '\n';
}

/** Emit with the project-local Prisma CLI and use its output as the schema source. */
export function loadPrisma8Schema(configPath: string, cwd: string, adapter: string): string {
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
    return envelope['targetFamily'] === 'mongo' ? prisma8MongoToPsl(emitted) : fromContract(emitted, adapter);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}
