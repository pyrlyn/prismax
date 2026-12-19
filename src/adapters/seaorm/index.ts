/** SeaORM 2 entities for existing SQLite tables. Does not generate migrations. */
import { DiagnosticBag, type Adapter, type AdapterOptions, type AdapterOutput } from '../../core/adapter.js';
import type { IrModel, IrScalarField, IrSchema, ScalarType } from '../../core/ir.js';
import { toSnakeCase } from '../../core/names.js';
import { docLines, generatedBy } from '../shared.js';

export type SeaOrmOptions = AdapterOptions;

const scalars: Partial<Record<ScalarType, string>> = {
  String: 'String', Boolean: 'bool', Int: 'i32', BigInt: 'i64', Float: 'f64', Bytes: 'Vec<u8>',
};
const keywords = new Set(
  ('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move ' +
    'mut pub ref return self static struct super trait true type unsafe use where while abstract become box do final ' +
    'macro override priv typeof unsized virtual yield try gen union').split(' '),
);
// Macros and Rust modules own these names. Avoid Column variants like Self.
const reservedFields = ['self', 'entity', 'model', 'column', 'primary_key', 'relation', 'active_model', 'column_type'];
const header = '// ' + generatedBy('seaorm');

function nameOf(name: string, fallback: string): string {
  const snake = toSnakeCase(name).replace(/[^a-z0-9_]/g, '');
  const base = /^[a-z]/.test(snake) ? snake : fallback;
  return keywords.has(base) ? base + '_field' : base;
}

// SeaORM independently derives its Column enum with UpperCamelCase.
function variant(ident: string): string {
  return ident.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
}

function claim(base: string, names: Set<string>, variants?: Set<string>): string {
  let name = base;
  for (let suffix = 2; names.has(name) || variants?.has(variant(name)); ++suffix) name = base + '_' + suffix;
  names.add(name);
  variants?.add(variant(name));
  return name;
}

function rustString(input: string): string {
  let output = '"';
  for (const ch of input) {
    if (ch === '"' || ch === '\\') output += '\\' + ch;
    else if (/[\p{Cc}\p{Cs}]/u.test(ch)) output += '\\u{' + ch.codePointAt(0)?.toString(16) + '}';
    else output += ch;
  }
  return output + '"';
}

function rustDocs(doc: string | null): string[] {
  return docLines(doc).flatMap((line) => line.split(/\r|\u2028|\u2029/u)).map((line) => '/// ' + line.trimEnd());
}

interface Column {
  readonly field: IrScalarField;
  readonly rustType: string;
}

function isAuto(field: IrScalarField): boolean {
  return field.default?.kind === 'function' && field.default.name === 'autoincrement';
}

function renderModel(model: IrModel, diagnostics: DiagnosticBag): string | null {
  const at = { model: model.name };
  if (model.isIgnored) {
    diagnostics.info('IGNORED_MODEL', 'The ignored model is not generated.', at);
    return null;
  }
  if (model.schema !== null) {
    diagnostics.error('UNSUPPORTED_SCHEMA', 'SQLite entities do not support Prisma namespaces.', at);
    return null;
  }
  const key = model.primaryKey?.fields ?? [];
  if (key.length < 1 || key.length > 12) {
    diagnostics.error('UNSUPPORTED_PRIMARY_KEY', 'SeaORM requires an explicit primary key with one to twelve fields.', at);
    return null;
  }

  const columns = new Map<string, Column>();
  let valid = true;
  for (const field of model.fields) {
    const position = { ...at, field: field.name };
    if (field.kind === 'relation') {
      if (!field.isIgnored) diagnostics.warning('OMITTED_RELATION', 'SeaORM relation helpers are not generated.', position);
      continue;
    }
    if (field.kind !== 'scalar' || field.isIgnored || field.isList || field.nativeType !== null || scalars[field.type] === undefined) {
      diagnostics.error('UNSUPPORTED_FIELD', 'Entity skipped: the field type, native annotation, list, or ignored column has no mapping in this adapter.', position);
      valid = false;
      continue;
    }
    const type = scalars[field.type]!;
    if (isAuto(field) && (key.length !== 1 || key[0] !== field.name || field.type !== 'Int')) {
      diagnostics.error('UNSUPPORTED_AUTOINCREMENT', 'Autoincrement is only mapped for a single SQLite Int primary key.', position);
      valid = false;
      continue;
    }
    if (field.default !== null && !isAuto(field)) {
      diagnostics.warning('OMITTED_DEFAULT', 'This default is not recreated. Set the value explicitly or supply the database default separately.', position);
    }
    if (field.isUpdatedAt) diagnostics.warning('OMITTED_UPDATED_AT', 'The application must set updated timestamps itself.', position);
    columns.set(field.name, { field, rustType: field.isRequired ? type : 'Option<' + type + '>' });
  }
  for (const k of key) {
    const col = columns.get(k);
    if (col === undefined || !col.field.isRequired || !['Int', 'BigInt', 'String'].includes(col.field.type)) {
      diagnostics.error('UNSUPPORTED_PRIMARY_KEY', 'Primary-key fields must be mapped, required Int, BigInt, or String fields.', { ...at, field: k });
      valid = false;
    }
  }
  if (!valid) return null;
  if (model.uniques.length + model.indexes.length > 0) {
    diagnostics.warning('OMITTED_INDEX', 'Secondary indexes and unique constraints are not recreated; retain them on the existing database.', at);
  }

  const taken = new Set(reservedFields);
  const variants = new Set(['Self', 'Table']);
  const lines = [header, '', 'use sea_orm::entity::prelude::*;', '', ...rustDocs(model.documentation),
    '#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]',
    '#[sea_orm(table_name = ' + rustString(model.dbName) + ')]', 'pub struct Model {'];
  // DeriveEntityModel takes composite-key order from declaration order.
  const ordered = [...key, ...[...columns.keys()].filter((k) => !key.includes(k))];
  for (const name of ordered) {
    const { field, rustType } = columns.get(name)!;
    const ident = claim(nameOf(name, 'column_field'), taken, variants);
    const attrs = ['column_name = ' + rustString(field.dbName)];
    if (key.includes(name)) attrs.push('primary_key', 'auto_increment = ' + String(isAuto(field)));
    if (field.type === 'String') {
      attrs.push('column_type = "Text"');
      if (!field.isRequired) attrs.push('nullable');
    }
    lines.push(...rustDocs(field.documentation).map((line) => '    ' + line));
    lines.push('    #[sea_orm(' + attrs.join(', ') + ')]', '    pub ' + ident + ': ' + rustType + ',');
  }
  lines.push('}', '', '#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]', 'pub enum Relation {}',
    '', 'impl ActiveModelBehavior for ActiveModel {}', '');
  return lines.join('\n');
}

export const seaormAdapter: Adapter<SeaOrmOptions> = {
  name: 'seaorm',
  generate(ir: IrSchema, options: SeaOrmOptions = {}): AdapterOutput {
    const diagnostics = new DiagnosticBag();
    const provider = options.provider ?? ir.provider;
    if (provider !== 'sqlite') {
      diagnostics.error('UNSUPPORTED_PROVIDER', 'SeaORM currently supports only the SQLite provider (got ' + (provider ?? 'none') + ').');
      return { files: [], diagnostics: diagnostics.items };
    }
    const taken = new Set(['mod', 'lib', 'main']);
    const files = [];
    const modules = [];
    for (const model of ir.models) {
      const contents = renderModel(model, diagnostics);
      if (contents === null) continue;
      const module = claim(nameOf(model.name, 'entity_model'), taken);
      files.push({ path: 'entities/' + module + '.rs', contents });
      modules.push('pub mod ' + module + ';');
    }
    if (files.length > 0) {
      files.unshift({ path: 'entities/mod.rs', contents: [header, '', ...modules, ''].join('\n') });
    }
    return { files, diagnostics: diagnostics.items };
  },
};
