import { DiagnosticBag, type Adapter } from '../../core/adapter.js';
import type { IrModel, IrScalarField, ScalarType } from '../../core/ir.js';
import { claim, generatedBy } from '../shared.js';

const fields: Partial<Record<ScalarType, string>> = {
  String: 'TextField', Boolean: 'BooleanField', Int: 'IntegerField',
  BigInt: 'BigIntegerField', Float: 'FloatField', Bytes: 'BlobField',
};

const pythonKeywords = new Set(
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '),
);

// Avoid overriding Peewee's class methods, instance methods, and special metadata.
const modelMembers = new Set(
  'Meta DoesNotExist add_index alias bind bind_ctx bulk_create bulk_update clone coerce copy create create_table delete delete_by_id delete_instance dependencies dirty_field_names dirty_fields drop_table filter get get_by_id get_id get_or_create get_or_none index insert insert_from insert_many is_alias is_dirty noop raw replace replace_many save select set_by_id table_exists truncate_table unwrap update validate_model'.split(' '),
);

function pythonName(name: string): string {
  if (name.startsWith('_') || pythonKeywords.has(name)) return 'prisma_' + name;
  return name;
}

function py(value: string): string {
  return JSON.stringify(value);
}

// Peewee quotes complete SQLite identifiers; deliberately decline names that could
// conflict with this quoting convention instead of claiming arbitrary SQL support.
function usableSqlName(name: string): boolean {
  return name !== '' && !name.includes('"') && !name.includes('\0');
}

function renderModel(model: IrModel, className: string, bag: DiagnosticBag): string {
  const at = { model: model.name };
  const keys = model.primaryKey?.fields ?? [];
  const attributes = new Map<string, string>();
  const taken = new Set(modelMembers);
  const lines = [`class ${className}(_PrismaBase):`];
  if (model.schema !== null || !usableSqlName(model.dbName)) {
    bag.error('UNSUPPORTED_TABLE_NAME', 'Peewee SQLite needs an unqualified table name without double quotes or NUL.', at);
  }
  if (keys.length === 0) bag.error('MISSING_PRIMARY_KEY', 'Peewee models require an explicit Prisma primary key.', at);

  for (const field of model.fields) {
    const where = { ...at, field: field.name };
    if (field.isIgnored) {
      bag.warning('OMITTED_IGNORED_FIELD', 'Ignored field was not emitted.', where);
      continue;
    }
    if (field.kind === 'relation') {
      bag.warning('OMITTED_RELATION_HELPER', 'Relation helper omitted; scalar foreign-key columns remain mapped.', where);
      continue;
    }

    if (field.kind !== 'scalar' || field.isList || field.nativeType !== null || !fields[field.type]) {
      bag.error('UNSUPPORTED_TYPE', `Cannot map ${field.type}${field.isList ? '[]' : ''} to a Peewee SQLite field.`, where);
      continue;
    }
    if (!usableSqlName(field.dbName)) {
      bag.error('UNSUPPORTED_COLUMN_NAME', 'Peewee SQLite column names cannot contain double quotes or NUL.', where);
      continue;
    }

    const isKey = keys.includes(field.name);
    if (isKey && (!field.isRequired || !['Int', 'BigInt', 'String'].includes(field.type))) {
      bag.error('UNSUPPORTED_PRIMARY_KEY', 'A primary-key column must be required and Int, BigInt, or String.', where);
      continue;
    }
    const name = claim(pythonName(field.name), taken);
    attributes.set(field.name, name);
    if (name !== field.name) bag.info('RENAMED_ATTRIBUTE', `Python attribute emitted as ${name}.`, where);
    lines.push(renderField(field, name, isKey && keys.length === 1, bag, where));
  }
  const keyNames = keys.map((name) => attributes.get(name));
  if (keyNames.some((name) => name === undefined)) {
    bag.error('UNSUPPORTED_PRIMARY_KEY', 'A primary-key column was not mapped.', at);
  }
  if (attributes.size === 0) bag.error('NO_COLUMNS', 'No supported columns were mapped.', at);

  if (model.uniques.length + model.indexes.length > 0) {
    bag.warning('OMITTED_INDEX', 'Secondary indexes and unique constraints are not recreated; retain them on the existing database.', at);
  }

  lines.push('', '    class Meta:', `        table_name = ${py(model.dbName)}`);
  if (keyNames.length > 1) {
    lines.push(`        primary_key = _peewee.CompositeKey(${keyNames.map((name) => py(name ?? '')).join(', ')})`);
  }
  return lines.join('\n');
}

function renderField(field: IrScalarField, name: string, singleKey: boolean, bag: DiagnosticBag, at: { model: string; field: string }): string {
  const auto = singleKey && field.type === 'Int' && field.default?.kind === 'function' && field.default.name === 'autoincrement';
  if (field.default !== null && !auto) {
    bag.warning('OMITTED_DEFAULT', 'Default was not copied to the model; use the existing SQLite default or supply a value.', at);
  }
  if (field.isUpdatedAt) bag.warning('OMITTED_UPDATED_AT', 'Prisma Client @updatedAt behavior is not generated.', at);
  const args = [`column_name=${py(field.dbName)}`];
  if (!field.isRequired) args.push('null=True');
  if (singleKey && !auto) args.push('primary_key=True');
  return `    ${name} = _peewee.${auto ? 'AutoField' : fields[field.type]}(${args.join(', ')})`;
}

export const peeweeAdapter: Adapter = {
  name: 'peewee',
  generate(ir, opts) {
    const bag = new DiagnosticBag();
    const provider = opts?.provider ?? ir.provider;
    if (provider !== 'sqlite') {
      bag.error(provider === null ? 'MISSING_PROVIDER' : 'UNSUPPORTED_PROVIDER', 'Peewee generation supports only SQLite.');
      return { files: [], diagnostics: bag.items };
    }

    const taken = new Set(['_peewee', '_database', '_PrismaBase', 'bind_sqlite']);
    const models: string[] = [];
    for (const model of ir.models) {
      if (model.isIgnored) {
        bag.warning('OMITTED_IGNORED_MODEL', 'Ignored model was not emitted.', { model: model.name });
        continue;
      }
      const name = claim(pythonName(model.name), taken);
      if (name !== model.name) bag.info('RENAMED_MODEL', `Python class emitted as ${name}.`, { model: model.name });
      models.push(renderModel(model, name, bag));
    }
    if (bag.items.some((item) => item.severity === 'error')) return { files: [], diagnostics: bag.items };
    const contents = [
      `# ${generatedBy('peewee')}`, 'import peewee as _peewee', '', '', '_database = _peewee.DatabaseProxy()',
      '', '', 'def bind_sqlite(database):', '    """Bind these models to an existing peewee.SqliteDatabase."""',
      '    _database.initialize(database)', '', '', 'class _PrismaBase(_peewee.Model):',
      '    class Meta:', '        database = _database', '', '', models.join('\n\n\n'),
    ].join('\n').trimEnd() + '\n';
    return { files: [{ path: 'models.py', contents }], diagnostics: bag.items };
  },
};
