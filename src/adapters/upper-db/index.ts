/** Generates deliberately narrow, SQLite-backed upper/db models. */
import { DiagnosticBag, type Adapter, type AdapterOptions, type AdapterOutput } from '../../core/adapter.js';
import type { IrSchema, ScalarType } from '../../core/ir.js';
import { toPascalCase } from '../../core/names.js';

export type UpperDbOptions = AdapterOptions;

const types: Readonly<Partial<Record<ScalarType, string>>> = {
  String: 'string', Boolean: 'bool', Int: 'int32', BigInt: 'int64',
  Float: 'float64', DateTime: 'time.Time', Bytes: '[]byte',
};
const dbIdentifier = /^[A-Za-z_][A-Za-z0-9_]*$/u;
const goIdentifier = /^[A-Z][A-Za-z0-9_]*$/u;

function generate(ir: IrSchema, options?: UpperDbOptions): AdapterOutput {
  const bag = new DiagnosticBag();
  if ((options?.provider ?? ir.provider) !== 'sqlite') {
    bag.error('UPPER_DB_PROVIDER', 'UPPER_DB currently supports only SQLite.');
    return { files: [], diagnostics: bag.items };
  }

  const usedStructs = new Set<string>();
  const usedTables = new Set<string>();
  const declarations: string[] = [];
  let usesTime = false;
  if (ir.schemas.length > 0 || ir.enums.length > 0) {
    bag.error('UPPER_DB_SCHEMA', 'Multiple database schemas and enums are not supported.');
  }
  for (const model of ir.models) {
    const at = { model: model.name };
    const name = toPascalCase(model.name);
    const foldedTable = model.dbName.toLowerCase();
    if (!goIdentifier.test(name) || usedStructs.has(name)) {
      bag.error('UPPER_DB_IDENTIFIER', 'Model name cannot be represented by a distinct exported Go identifier.', at);
    }
    usedStructs.add(name);
    if (!dbIdentifier.test(model.dbName) || foldedTable.startsWith('sqlite_') || usedTables.has(foldedTable)) {
      bag.error('UPPER_DB_IDENTIFIER', 'Expected a distinct simple SQLite table name not reserved by SQLite.', at);
    }
    usedTables.add(foldedTable);
    if (model.isIgnored || model.schema !== null) {
      bag.error('UPPER_DB_MODEL', 'Ignored models and per-model database schemas are not supported.', at);
    }
    if (model.uniques.length > 0 || model.indexes.length > 0) {
      bag.error('UPPER_DB_INDEX', 'Unique constraints and indexes other than the primary key are not supported.', at);
    }
    const pk = model.primaryKey;
    const pkField = pk?.fields.length === 1 ? model.fields.find((field) => field.name === pk.fields[0]) : undefined;
    if (pkField?.kind !== 'scalar' || !pkField.isRequired ||
        (pkField.type !== 'String' && pkField.type !== 'Int' && pkField.type !== 'BigInt')) {
      bag.error('UPPER_DB_PRIMARY_KEY', 'Expected exactly one required String, Int or BigInt primary-key field.', at);
    }

    const usedFields = new Set<string>(['TableName']);
    const usedColumns = new Set<string>();
    const fields: string[] = [];
    for (const field of model.fields) {
      const location = { ...at, field: field.name };
      if (field.kind === 'relation') {
        bag.error('UPPER_DB_RELATION', 'UPPER_DB relation generation is not supported.', location);
        continue;
      }
      if (field.kind !== 'scalar' || field.isList || field.isIgnored || field.nativeType !== null || field.isForeignKey ||
          !Object.hasOwn(types, field.type)) {
        bag.error('UPPER_DB_FIELD', 'Unsupported UPPER_DB field type or modifier (native type, list, ignored field or foreign key).', location);
        continue;
      }
      const fieldName = toPascalCase(field.name);
      const foldedColumn = field.dbName.toLowerCase();
      if (!goIdentifier.test(fieldName) || usedFields.has(fieldName) ||
          !dbIdentifier.test(field.dbName) || usedColumns.has(foldedColumn)) {
        bag.error('UPPER_DB_IDENTIFIER', 'Expected a distinct exported Go field and a distinct simple SQLite column name.', location);
        continue;
      }
      usedFields.add(fieldName);
      usedColumns.add(foldedColumn);
      if (field.isUpdatedAt) {
        bag.error('UPPER_DB_UPDATED_AT', '@updatedAt is not supported; UPPER_DB timestamp behavior differs from Prisma.', location);
      }
      const isPk = pkField === field;
      const defaultValue = field.default;
      const auto = isPk && (field.type === 'Int' || field.type === 'BigInt') &&
        defaultValue?.kind === 'function' && defaultValue.name === 'autoincrement' && defaultValue.args.length === 0;
      if (defaultValue !== null && !auto) {
        bag.error('UPPER_DB_DEFAULT', 'Only autoincrement() on an integer primary key is supported.', location);
      }

      const tag = [field.dbName];
      if (auto) tag.push('omitempty');
      const type = types[field.type]!;
      usesTime ||= type === 'time.Time';
      fields.push('\t' + fieldName + ' ' + (field.isRequired ? '' : '*') + type + ' \x60db:"' + tag.join(',') + '"\x60');
    }
    declarations.push(
      ['type ' + name + ' struct {', ...fields, '}', '', 'func (' + name + ') TableName() string { return ' + JSON.stringify(model.dbName) + ' }'].join('\n'),
    );
  }

  const contents = [
    '// Code generated by prisma-x (upper-db adapter). DO NOT EDIT.',
    'package models',
    '',
    ...(usesTime ? ['import "time"'] : []), '',
    declarations.join('\n\n'),
    '',
  ].join('\n');
  const files = bag.items.length === 0 && declarations.length > 0 ? [{ path: 'models/models.go', contents }] : [];
  return { files, diagnostics: bag.items };
}

export const upperDbAdapter: Adapter<UpperDbOptions> = { name: 'upper-db', generate };
