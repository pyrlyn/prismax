import { DiagnosticBag, type Adapter, type AdapterOptions, type AdapterOutput } from '../../core/adapter.js';
import type { IrModel, IrScalarField, IrSchema, ScalarType } from '../../core/ir.js';
import { generatedBy } from '../shared.js';

const NAME = 'doctrine';
const NS = 'Prismax\\Doctrine\\Entity';
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SQL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_ -]*$/;
// PHP class names and import aliases are case-insensitive, including on Linux.
const RESERVED = new Set(('abstract and array as bool break callable case catch class clone const continue declare default ' +
  'die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends false final ' +
  'finally float fn for foreach function global goto if implements include include_once instanceof insteadof int interface ' +
  'isset iterable list match mixed namespace never new null object or orm parent print private protected public readonly ' +
  'require require_once resource return self static string switch throw trait true try unset use var void while xor yield').split(' '));

interface ColumnType {
  readonly php: 'string' | 'bool' | 'int' | 'float';
  readonly doctrine: 'text' | 'boolean' | 'integer' | 'float';
}

const COLUMNS: Readonly<Partial<Record<ScalarType, ColumnType>>> = {
  String: { php: 'string', doctrine: 'text' },
  Boolean: { php: 'bool', doctrine: 'boolean' },
  Int: { php: 'int', doctrine: 'integer' },
  Float: { php: 'float', doctrine: 'float' },
};

// Escape both PHP's string syntax and interpolation; JSON's \u escapes are not PHP.
function phpString(s: string): string {
  return '"' + s.replace(/[\\\"$\x00-\x1f\x7f]/g, (ch) => {
    if (ch === '\\' || ch === '"' || ch === '$') return '\\' + ch;
    return '\\x' + ch.charCodeAt(0).toString(16).padStart(2, '0');
  }) + '"';
}

function storageName(s: string): boolean {
  return SQL_IDENTIFIER.test(s) && s.trim() === s;
}

// Doctrine's mapping driver recognizes these quotation markers. The database
// receives the actual mapped name, with its platform's identifier delimiters.
function quotedName(s: string): string {
  return phpString('\x60' + s + '\x60');
}

function literal(field: IrScalarField): string | null {
  if (field.default?.kind !== 'literal') return null;
  const value = field.default.value;
  if (field.type === 'String' && typeof value === 'string' && !value.includes('\0')) return phpString(value);
  if (field.type === 'Boolean' && typeof value === 'boolean') return String(value);
  if (field.type === 'Int' && typeof value === 'number' && Number.isInteger(value) &&
      value >= -2147483648 && value <= 2147483647) return String(value);
  if (field.type === 'Float' && typeof value === 'number' && Number.isFinite(value)) {
    if (Object.is(value, -0)) return '-0.0';
    const number = String(value);
    return /[.e]/i.test(number) ? number : number + '.0';
  }
  return null;
}

function renderField(field: IrScalarField, id: boolean, model: string, bag: DiagnosticBag): string[] {
  const at = { model, field: field.name };
  const type = COLUMNS[field.type];
  if (field.nativeType !== null || field.isList || field.isUpdatedAt || type === undefined) {
    bag.error('DOCTRINE_UNSUPPORTED_FIELD', 'Only non-list String, Boolean, Int and Float without native attributes are supported.', at);
    return [];
  }
  const presentDefault = field.default;
  const generated = presentDefault?.kind === 'function' && presentDefault.name === 'autoincrement' &&
    presentDefault.generatedBy === 'database' && presentDefault.args.length === 0 && id && field.type === 'Int';
  const defaultValue = literal(field);
  if (presentDefault !== null && !generated && defaultValue === null) {
    bag.error('DOCTRINE_UNSUPPORTED_DEFAULT', 'Only type-matching literals and Int primary-key autoincrement are supported.', at);
    return [];
  }

  const out: string[] = [];
  if (id) out.push('    #[ORM\\Id]');
  if (generated) out.push('    #[ORM\\GeneratedValue(strategy: "IDENTITY")]');
  const options = defaultValue === null ? '' : ", options: ['default' => " + defaultValue + ']';
  out.push('    #[ORM\\Column(name: ' + quotedName(field.dbName) + ', type: "' + type.doctrine +
    '", nullable: ' + String(!field.isRequired) + options + ')]');
  const nullable = generated || !field.isRequired;
  const initializer = defaultValue ?? (nullable ? 'null' : null);
  out.push('    public ' + (nullable ? '?' : '') + type.php + ' $' + field.name +
    (initializer === null ? '' : ' = ' + initializer) + ';', '');
  return out;
}

function renderEntity(model: IrModel, bag: DiagnosticBag): string {
  const at = { model: model.name };
  const idName = model.primaryKey?.fields.length === 1 ? model.primaryKey.fields[0] : undefined;
  const id = model.fields.find((field) => field.name === idName);
  if (id?.kind !== 'scalar' || (id.type !== 'Int' && id.type !== 'String') || !id.isRequired || id.isList) {
    bag.error('DOCTRINE_UNSUPPORTED_ID', 'Doctrine requires one non-null Int or String primary-key field in this adapter.', at);
  }
  if (model.isIgnored || model.schema !== null) {
    bag.error('DOCTRINE_UNSUPPORTED_MODEL', 'Ignored or namespaced models cannot be mapped to SQLite entities.', at);
  }
  if (model.uniques.length || model.indexes.length) {
    bag.error('DOCTRINE_UNSUPPORTED_INDEX', 'Unique constraints or indexes are not yet generated.', at);
  }

  const seen = new Set<string>();
  const out = ['<?php', '// ' + generatedBy(NAME), 'declare(strict_types=1);', '', 'namespace ' + NS + ';', '',
    'use Doctrine\\ORM\\Mapping as ORM;', '', '#[ORM\\Entity]', '#[ORM\\Table(name: ' + quotedName(model.dbName) + ')]',
    'class ' + model.name, '{'];
  for (const f of model.fields) {
    const location = { model: model.name, field: f.name };
    if (f.kind === 'relation' || (f.kind === 'scalar' && f.isForeignKey)) {
      bag.error('DOCTRINE_UNSUPPORTED_RELATION', 'Association and foreign-key mappings are not yet generated.', location);
      continue;
    }
    if (f.kind !== 'scalar' || f.isIgnored) {
      bag.error('DOCTRINE_UNSUPPORTED_FIELD', 'Ignored, enum, or unsupported-type fields cannot be mapped.', location);
      continue;
    }
    const foldName = f.dbName.toLowerCase();
    if (!IDENTIFIER.test(f.name) || f.name.toLowerCase() === 'this' || !storageName(f.dbName) || seen.has(foldName)) {
      bag.error('DOCTRINE_FIELD_NAME', 'Invalid PHP property name or invalid/ambiguous SQLite column name.', location);
      continue;
    }
    seen.add(foldName);
    out.push(...renderField(f, f.name === idName, model.name, bag));
  }
  if (out.at(-1) === '') out.pop();
  out.push('}', '');
  return out.join('\n');
}

function generateDoctrine(ir: IrSchema, options?: AdapterOptions): AdapterOutput {
  const bag = new DiagnosticBag();
  const provider = options?.provider ?? ir.provider;
  if (provider !== 'sqlite' || (ir.provider !== null && ir.provider !== 'sqlite') || ir.schemas.length) {
    bag.error('DOCTRINE_UNSUPPORTED_PROVIDER', 'The initial Doctrine adapter accepts only SQLite schemas.');
    return { files: [], diagnostics: bag.items };
  }

  const classes = new Set<string>();
  const tables = new Set<string>();
  const files = [];
  for (const model of ir.models) {
    const className = model.name.toLowerCase();
    const tableName = model.dbName.toLowerCase();
    if (!IDENTIFIER.test(model.name) || model.name.startsWith('__') || RESERVED.has(className) || classes.has(className)) {
      bag.error('DOCTRINE_CLASS_NAME', 'Invalid, reserved or ambiguous PHP class name.', { model: model.name });
      continue;
    }
    if (!storageName(model.dbName) || tableName.startsWith('sqlite_') || tables.has(tableName)) {
      bag.error('DOCTRINE_TABLE_NAME', 'Invalid or ambiguous SQLite table name.', { model: model.name });
      continue;
    }
    classes.add(className);
    tables.add(tableName);
    files.push({ path: model.name + '.php', contents: renderEntity(model, bag) });
  }
  return { files: bag.items.length ? [] : files, diagnostics: bag.items };
}

export const doctrineAdapter: Adapter = { name: NAME, generate: generateDoctrine };
