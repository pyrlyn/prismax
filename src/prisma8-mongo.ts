/** Loss-checked import of the narrow Prisma 8 Mongo wire contract into the Mongoose adapter's PSL input. */
import { isDeepStrictEqual } from 'node:util';

type Obj = Record<string, unknown>;
type Field = { name: string; stored: string; scalar?: Codec; object?: string; list: boolean; nullable: boolean };
type Codec = { psl: string; bson: string; native?: string };

const codecs = new Map<string, Codec>([
  ['mongo/string@1', { psl: 'String', bson: 'string' }],
  ['mongo/objectId@1', { psl: 'String', bson: 'objectId', native: 'ObjectId' }],
  ['mongo/bool@1', { psl: 'Boolean', bson: 'bool' }],
  ['mongo/int32@1', { psl: 'Int', bson: 'int' }],
  ['mongo/double@1', { psl: 'Float', bson: 'double' }],
  ['mongo/date@1', { psl: 'DateTime', bson: 'date' }],
  ['mongo/binary@1', { psl: 'Bytes', bson: 'binData' }],
]);

function fail(path: string, reason: string): never {
  throw new Error('Unsupported Prisma 8 Mongo contract at ' + path + ': ' + reason);
}

function object(value: unknown, path: string, keys?: readonly string[]): Obj {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(path, 'expected an object');
  const result = value as Obj;
  if (keys) for (const key of Object.keys(result)) if (!keys.includes(key)) fail(path, 'unexpected property ' + key);
  return result;
}

function sameKeys(a: Obj, b: Obj, path: string): void {
  if (!isDeepStrictEqual(Object.keys(a).sort(), Object.keys(b).sort())) fail(path, 'inconsistent keys');
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0 || /[\u0000-\u001f]/u.test(value)) fail(path, 'expected a safe nonempty string');
  return value;
}

function ident(value: unknown, path: string): string {
  const name = string(value, path);
  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/u.test(name)) fail(path, 'not a supported PSL identifier');
  return name;
}

function fields(value: unknown, path: string, storedNames?: Obj): Field[] {
  const entries = object(value, path);
  if (storedNames) sameKeys(entries, storedNames, path);
  const paths = new Set<string>();
  return Object.entries(entries).map(([key, raw]) => {
    const here = path + '.' + key;
    const name = ident(key, here);
    const stored = storedNames
      ? string(object(storedNames[key], here + '.storage', ['field'])['field'], here + '.storage.field')
      : name;
    if (paths.has(stored)) fail(here, 'duplicate physical field');
    paths.add(stored);
    const field = object(raw, here, ['nullable', 'many', 'type']);
    const nullable = field['nullable'];
    if (typeof nullable !== 'boolean') fail(here, 'missing nullability');
    const list = Object.hasOwn(field, 'many');
    if (list) {
      const many = object(field['many'], here + '.many', ['elementNullable']);
      if (nullable || many['elementNullable'] !== false) fail(here, 'nullable lists and nullable list elements are not representable');
    }
    const rawType = object(field['type'], here + '.type');
    if (rawType['kind'] === 'scalar') {
      object(rawType, here + '.type', ['kind', 'codecId']);
      const codecId = string(rawType['codecId'], here + '.type.codecId');
      const scalar = codecs.get(codecId);
      if (!scalar) fail(here, 'unsupported BSON codec ' + codecId);
      return { name, stored, scalar, list, nullable };
    }
    if (rawType['kind'] !== 'valueObject') fail(here, 'unsupported contract type');
    object(rawType, here + '.type', ['kind', 'entityKind', 'entityName', 'namespaceId', 'plane']);
    if (rawType['entityKind'] !== 'valueObject' || rawType['namespaceId'] !== 'unbound' || rawType['plane'] !== 'storage') {
      fail(here, 'unsupported value object reference');
    }
    return { name, stored, object: ident(rawType['entityName'], here + '.type.entityName'), list, nullable };
  });
}

function validator(modelFields: readonly Field[], values: ReadonlyMap<string, Field[]>, active = new Set<string>()): Obj {
  const props = modelFields.map((field): [string, Obj] => {
    let node: Obj;
    if (field.scalar) {
      node = { bsonType: field.nullable ? ['null', field.scalar.bson] : field.scalar.bson };
    } else {
      const name = field.object!;
      if (active.has(name)) fail(name, 'recursive value object');
      const nested = values.get(name);
      if (!nested) fail(name, 'unknown value object');
      const shape = validator(nested, values, new Set([...active, name]));
      node = field.nullable ? { oneOf: [{ bsonType: 'null' }, shape] } : shape;
    }
    if (field.list) node = { bsonType: 'array', items: node };
    return [field.stored, node];
  });
  return {
    additionalProperties: false, bsonType: 'object',
    properties: Object.fromEntries(props),
    required: modelFields.filter((field) => !field.nullable).map((field) => field.stored).sort(),
  };
}

function render(field: Field, id: boolean, now: boolean): string {
  const type = (field.scalar?.psl ?? field.object) + (field.list ? '[]' : field.nullable ? '?' : '');
  const attrs: string[] = [];
  if (id) {
    if (field.nullable || field.list || !field.scalar || !['string', 'objectId'].includes(field.scalar.bson)) {
      fail(field.name, '_id must be a required single BSON string or ObjectId');
    }
    attrs.push('@id');
    // Native Prisma 8 lets MongoDB assign ObjectId keys; preserve that actual behavior.
    if (field.scalar.bson === 'objectId') attrs.push('@default(auto())');
  }
  if (now) {
    if (id || field.list || field.nullable || field.scalar?.bson !== 'date') fail(field.name, 'timestamp default is not representable');
    attrs.push('@default(now())');
  }
  if (field.stored !== field.name) attrs.push('@map(' + JSON.stringify(field.stored) + ')');
  if (field.scalar?.native) attrs.push('@db.' + field.scalar.native);
  return '  ' + [field.name, type, ...attrs].join(' ');
}

/** Import formatVersion 1 Mongo contracts with no feature loss; this does not run Prisma migrations. */
export function prisma8MongoToPsl(input: unknown): string {
  const contract = object(input, 'contract', ['formatVersion', 'targetFamily', 'target', 'profileHash', 'roots',
    'domain', 'storage', 'execution', 'requiredCapabilities', 'extensions', 'meta', '_generated']);
  if (contract['formatVersion'] !== 1 || contract['targetFamily'] !== 'mongo' || contract['target'] !== 'mongo') {
    fail('contract', 'expected formatVersion 1 with targetFamily/target mongo');
  }
  if (!isDeepStrictEqual(contract['requiredCapabilities'], [])) fail('requiredCapabilities', 'unsupported capabilities');
  object(contract['extensions'], 'extensions', []);
  object(contract['meta'], 'meta', []);

  const domain = object(contract['domain'], 'domain', ['namespaces']);
  const domainNs = object(domain['namespaces'], 'domain.namespaces', ['unbound']);
  const models = object(object(domainNs['unbound'], 'domain.unbound', ['models'])['models'], 'domain.models');
  const storage = object(contract['storage'], 'storage', ['namespaces', 'storageHash']);
  const storageNs = object(storage['namespaces'], 'storage.namespaces', ['unbound']);
  const mongo = object(storageNs['unbound'], 'storage.unbound', ['id', 'kind', 'entries']);
  if (mongo['id'] !== 'unbound' || mongo['kind'] !== 'mongo-database') fail('storage.unbound', 'wrong storage plane');
  const entries = object(mongo['entries'], 'storage.entries', ['collection', 'valueObject']);
  const collections = object(entries['collection'], 'storage.collections');
  const storageValues = Object.hasOwn(entries, 'valueObject') ? object(entries['valueObject'], 'storage.valueObjects') : {};
  const roots = object(contract['roots'], 'roots');
  sameKeys(roots, collections, 'roots');

  const values = new Map(Object.entries(storageValues).map(([key, raw]) => {
    const path = 'valueObject.' + key;
    return [ident(key, path), fields(object(raw, path, ['fields'])['fields'], path)] as const;
  }));

  const execution = Object.hasOwn(contract, 'execution')
    ? object(contract['execution'], 'execution', ['executionHash', 'mutations']) : {};
  const mutations = Object.hasOwn(execution, 'mutations') ? object(execution['mutations'], 'mutations', ['defaults']) : {};
  const defaults = Object.hasOwn(mutations, 'defaults') ? mutations['defaults'] : [];
  if (!Array.isArray(defaults)) fail('execution.mutations.defaults', 'expected an array');
  const timestamps = new Map<string, Set<string>>();
  for (const raw of defaults as unknown[]) {
    const item = object(raw, 'mutation.default', ['ref', 'onCreate']);
    const ref = object(item['ref'], 'mutation.default.ref', ['namespace', 'entry', 'field']);
    const action = object(item['onCreate'], 'mutation.default.onCreate', ['kind', 'id']);
    const collection = string(ref['entry'], 'mutation.default.ref.entry');
    const field = string(ref['field'], 'mutation.default.ref.field');
    if (ref['namespace'] !== 'unbound' || !Object.hasOwn(collections, collection) ||
      action['kind'] !== 'generator' || action['id'] !== 'timestampNow') fail('mutation.default', 'unsupported default');
    const seen = timestamps.get(collection) ?? new Set<string>();
    if (seen.has(field)) fail('mutation.default', 'duplicate default');
    seen.add(field);
    timestamps.set(collection, seen);
  }

  const blocks = ['datasource db {\n  provider = "mongodb"\n}'];
  for (const [name, valueFields] of values) {
    validator(valueFields, values, new Set([name]));
    if (Object.hasOwn(models, name)) fail(name, 'colliding model/value object');
    blocks.push('type ' + name + ' {\n' + valueFields.map((field) => render(field, false, false)).join('\n') + '\n}');
  }
  const bound = new Set<string>();
  for (const [collection, rawRoot] of Object.entries(roots)) {
    const binding = object(rawRoot, 'roots.' + collection, ['model', 'namespace']);
    const name = ident(binding['model'], 'roots.model');
    if (binding['namespace'] !== 'unbound' || bound.has(name) || !Object.hasOwn(models, name)) fail(name, 'invalid root model binding');
    bound.add(name);
    const model = object(models[name], 'model.' + name, ['fields', 'relations', 'storage']);
    object(model['relations'], name + '.relations', []);
    const map = object(model['storage'], name + '.storage', ['collection', 'fields']);
    if (map['collection'] !== collection) fail(name, 'collection does not match its root');
    const modelFields = fields(model['fields'], name + '.fields', object(map['fields'], name + '.storage.fields'));
    if (!modelFields.some((field) => field.stored === '_id')) fail(name, 'missing physical _id');
    const physical = object(collections[collection], collection, ['kind', 'validator']);
    const constraint = object(physical['validator'], collection + '.validator', ['kind', 'jsonSchema', 'validationAction', 'validationLevel']);
    if (physical['kind'] !== 'mongo-collection' || constraint['kind'] !== 'mongo-validator' ||
      constraint['validationAction'] !== 'error' || constraint['validationLevel'] !== 'strict' ||
      !isDeepStrictEqual(validator(modelFields, values), constraint['jsonSchema'])) {
      fail(collection, 'schema validator does not match the supported field shape');
    }
    const defaultsForModel = timestamps.get(collection) ?? new Set<string>();
    const lines = modelFields.map((field) => render(field, field.stored === '_id', defaultsForModel.delete(field.stored)));
    if (defaultsForModel.size !== 0) fail(collection, 'unmapped default field');
    lines.push('  @@map(' + JSON.stringify(collection) + ')');
    blocks.push('model ' + name + ' {\n' + lines.join('\n') + '\n}');
  }
  if (bound.size !== Object.keys(models).length || bound.size === 0) fail('roots', 'unbound or empty model set');
  return blocks.join('\n\n') + '\n';
}
