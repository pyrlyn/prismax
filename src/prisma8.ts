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

const actions: Readonly<Record<string, string>> = {
  noAction: 'NoAction', restrict: 'Restrict', cascade: 'Cascade', setNull: 'SetNull', setDefault: 'SetDefault',
};

function onlyKeys(value: JsonObject, allowed: readonly string[], where: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error(where + ': unsupported property ' + key + '.');
  }
}

/** One contract model, before its relations are added. */
interface ContractModel {
  readonly name: string;
  readonly tableName: string;
  readonly table: JsonObject;
  /** Column name to field name. */
  readonly names: ReadonlyMap<string, string>;
  readonly relations: JsonObject;
  /** PSL fields and block attributes. */
  readonly fields: string[];
  readonly attributes: string[];
}

function fieldNames(model: ContractModel, value: unknown, where: string): readonly string[] {
  const columns = list(value, where);
  if (columns.length === 0) throw new Error(model.name + ': empty ' + where + '.');
  return columns.map((column) => {
    const field = typeof column === 'string' ? model.names.get(column) : undefined;
    if (field === undefined) throw new Error(model.name + ': ' + where + ' must name mapped columns without options.');
    return field;
  });
}

function addIndexes(model: ContractModel): void {
  for (const value of list(model.table['indexes'], 'indexes')) {
    const index = object(value, 'index');
    // `prefix` only says how Prisma 8 derived the name. Methods, expressions, predicates and sort
    // orders have no place in the IR, so they stay rejected.
    onlyKeys(index, ['name', 'prefix', 'columns', 'unique'], model.name + ' index');
    if (index['unique'] !== false) throw new Error(model.name + ': unsupported unique index.');
    model.attributes.push('  @@index([' + fieldNames(model, index['columns'], 'index columns').join(', ') + '], map: '
      + JSON.stringify(text(index['name'], 'index name')) + ')');
  }
}

/** Finds the one unused relation field of `model` that joins these fields to `target`. */
function takeRelation(model: ContractModel, used: Set<string>, namespace: string, target: string,
  cardinalities: readonly string[], local: readonly string[], remote: readonly string[]): JsonObject & { readonly field: string } {
  const same = (value: unknown, expected: readonly string[]) => JSON.stringify(value) === JSON.stringify(expected);
  const found = Object.entries(model.relations).flatMap(([key, value]) => {
    const relation = object(value, model.name + '.' + key);
    const to = object(relation['to'], 'relation target');
    const on = object(relation['on'], 'relation fields');
    return to['model'] === target && to['namespace'] === namespace && !used.has(model.name + '.' + key)
      && cardinalities.includes(String(relation['cardinality'])) && same(on['localFields'], local) && same(on['targetFields'], remote)
      ? [{ ...relation, field: identifier(key, 'relation field name') }] : [];
  });
  const relation = found[0];
  if (relation === undefined || found.length > 1) {
    throw new Error(model.name + ': expected exactly one relation field to ' + target + ' for the foreign key on ('
      + local.join(', ') + ') = (' + remote.join(', ') + '). Declare both sides of the relation in the Prisma schema.');
  }
  onlyKeys(relation, ['field', 'to', 'cardinality', 'nullable', 'on'], model.name + '.' + relation.field);
  used.add(model.name + '.' + relation.field);
  return relation;
}

function addForeignKeys(model: ContractModel, models: readonly ContractModel[], used: Set<string>, namespace: string, sqlite: boolean): void {
  for (const value of list(model.table['foreignKeys'], 'foreignKeys')) {
    const key = object(value, 'foreign key');
    onlyKeys(key, ['source', 'target', 'name', 'onDelete', 'onUpdate', 'index'], model.name + ' foreign key');
    const source = object(key['source'], 'foreign key source');
    const target = object(key['target'], 'foreign key target');
    onlyKeys(target, ['namespaceId', 'tableName', 'columns'], model.name + ' foreign key target');
    const other = models.find((candidate) => candidate.tableName === target['tableName']);
    if (other === undefined || source['tableName'] !== model.tableName
      || source['namespaceId'] !== namespace || target['namespaceId'] !== namespace) {
      throw new Error(model.name + ': unsupported or inconsistent foreign key tables.');
    }
    // The supporting index is listed in `indexes`, `uniques` or `primaryKey` too; only check that it is there.
    const support = key['index'];
    if (support !== undefined && support !== false) {
      const name = object(support, 'foreign key index')['name'];
      if (name !== undefined && !list(model.table['indexes'], 'indexes').some((index) => object(index, 'index')['name'] === name)) {
        throw new Error(model.name + ': the foreign key refers to an unknown index.');
      }
    }
    const fields = fieldNames(model, source['columns'], 'foreign key columns');
    const references = fieldNames(other, target['columns'], 'foreign key columns');
    const from = takeRelation(model, used, namespace, other.name, ['N:1', '1:1'], fields, references);
    const to = takeRelation(other, used, namespace, model.name, ['1:N', '1:1'], references, fields);
    // An omitted action means NO ACTION in Prisma 8, but Restrict, SetNull or Cascade in the older language.
    const action = (property: 'onDelete' | 'onUpdate'): string => {
      const name = key[property] ?? 'noAction';
      if (typeof name !== 'string' || !Object.hasOwn(actions, name)) throw new Error(model.name + ': unsupported referential action.');
      return property + ': ' + actions[name];
    };
    // The contract has no relation names; a name of our own keeps several relations between two models apart.
    const relationName = JSON.stringify(model.name + '_' + from.field);
    const args = [relationName, 'fields: [' + fields.join(', ') + ']', 'references: [' + references.join(', ') + ']',
      action('onDelete'), action('onUpdate')];
    if (key['name'] !== undefined) {
      if (sqlite) throw new Error(model.name + ': named foreign keys are not supported for SQLite.');
      args.push('map: ' + JSON.stringify(text(key['name'], 'foreign key name')));
    }
    model.fields.push('  ' + from.field + ' ' + other.name + (from['nullable'] === true ? '?' : '') + ' @relation(' + args.join(', ') + ')');
    other.fields.push('  ' + to.field + ' ' + model.name + (to['cardinality'] === '1:N' ? '[]' : '?') + ' @relation(' + relationName + ')');
  }
}

/** Translate an SQL contract to PSL; throws instead of dropping anything it cannot express. */
export function prisma8SqlToPsl(raw: unknown, adapter: string): string {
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
  const parsed: ContractModel[] = [];
  for (const [modelName, modelValue] of Object.entries(models)) {
    const name = identifier(modelName, 'model name');
    const model = object(modelValue, name);
    const relations = object(model['relations'], 'relations');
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
    const attributes = [constraint(table['primaryKey'], 'id')];
    for (const unique of list(table['uniques'], 'uniques')) attributes.push(constraint(unique, 'unique'));
    if (tableName !== name) attributes.push('  @@map(' + JSON.stringify(tableName) + ')');
    if (!unbound) attributes.push('  @@schema("public")');
    parsed.push({ name, tableName, table, names, relations, fields: lines, attributes });
  }
  if (seen.size === 0 || seen.size !== Object.keys(tables).length || seen.size !== Object.keys(roots).length) {
    throw new Error('The Prisma 8 contract has no mapped models or contains unmapped tables.');
  }
  const used = new Set<string>();
  for (const model of parsed) {
    addIndexes(model);
    addForeignKeys(model, parsed, used, namespace, sqlite);
  }
  for (const { name, relations, fields, attributes } of parsed) {
    const rest = Object.keys(relations).filter((key) => !used.has(name + '.' + key));
    if (rest.length > 0) throw new Error(name + ': unsupported relations without a foreign key: ' + rest.join(', ') + '.');
    psl.push('model ' + name + ' {\n' + [...fields, ...attributes].join('\n') + '\n}');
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
    return envelope['targetFamily'] === 'mongo' ? prisma8MongoToPsl(emitted) : prisma8SqlToPsl(emitted, adapter);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}
