import { DiagnosticBag, type Adapter } from '../../core/adapter.js';
import { generatedBy } from '../shared.js';

const name = 'fluent';
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const storage = /^[A-Za-z_][A-Za-z0-9_ -]*$/;
const scalars = new Map([['Int', 'Int'], ['BigInt', 'Int64'], ['Float', 'Double'], ['Boolean', 'Bool'], ['String', 'String'], ['Bytes', 'Data']]);
const q = JSON.stringify;

export const fluentAdapter: Adapter = { name, generate(ir, options) {
  const bag = new DiagnosticBag();
  if ((options?.provider ?? ir.provider) !== 'sqlite' || (ir.provider !== null && ir.provider !== 'sqlite') || ir.schemas.length) {
    bag.error('FLUENT_PROVIDER', 'Fluent generation supports SQLite only.');
  }
  const tables = new Set<string>();
  const models: string[] = [];
  for (const model of ir.models) {
    const at = {model: model.name};
    const ids = model.primaryKey?.fields ?? [];
    if (!identifier.test(model.name) || !storage.test(model.dbName) || model.isIgnored || model.schema !== null
        || model.dbName.toLowerCase().startsWith('sqlite_') || tables.has(model.dbName.toLowerCase())
        || ids.length !== 1 || model.uniques.length || model.indexes.length) {
      bag.error('FLUENT_MODEL', 'Requires a portable table and single primary key without indexes, ignored models or namespaces.', at);
      continue;
    }
    tables.add(model.dbName.toLowerCase());
    const props: string[] = [];
    const cols = new Set<string>();
    for (const field of model.fields) {
      const id = ids.includes(field.name);
      const type = field.kind === 'scalar' ? scalars.get(field.type) : undefined;
      const details = {...at, field: field.name};
      if (field.kind !== 'scalar' || type === undefined || !identifier.test(field.name) || !storage.test(field.dbName)
          || field.nativeType !== null || field.isIgnored || field.isList || field.isForeignKey || field.isUpdatedAt
          || cols.has(field.dbName.toLowerCase()) || (id && (!field.isRequired || !['Int','Int64','String'].includes(type)))) {
        bag.error('FLUENT_FIELD', 'Unsupported field, column name, relationship, or primary-key type.', details);
        continue;
      }
      cols.add(field.dbName.toLowerCase());
      const identity = id && (type === 'Int' || type === 'Int64') && field.default?.kind === 'function'
        && field.default.name === 'autoincrement' && field.default.generatedBy === 'database' && field.default.args.length === 0;
      if (field.default !== null && !identity) {
        bag.error('FLUENT_DEFAULT', 'Only an integer primary-key identity default is supported.', details);
        continue;
      }
      props.push(id
        ? '    @ID(custom: ' + q(field.dbName) + ', generatedBy: ' + (identity ? '.database' : '.user') + ') public var id: ' + type + '?'
        : '    @' + (field.isRequired ? 'Field' : 'OptionalField') + '(key: ' + q(field.dbName) + ') public var field_' + field.name + ': ' + type + (field.isRequired ? '' : '?'));
    }
    models.push('public final class Entity_' + model.name + ': Model, @unchecked Sendable {\n'
      + '    public static let schema = ' + q(model.dbName) + '\n' + props.join('\n') + '\n    public init() {}\n}');
  }
  if (!ir.models.length) bag.error('FLUENT_EMPTY', 'No models to generate.');
  return { files: bag.items.length ? [] : [{ path:'Models.swift', contents:'// ' + generatedBy(name)
    + '\nimport Foundation\nimport FluentKit\n\n' + models.join('\n\n') + '\n' }], diagnostics:bag.items };
}};
