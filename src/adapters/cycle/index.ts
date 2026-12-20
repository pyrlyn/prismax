import { DiagnosticBag, type Adapter, type GeneratedFile } from '../../core/adapter.js';
import type { IrScalarField, ScalarType } from '../../core/ir.js';
import { generatedBy } from '../shared.js';

const name = 'cycle';
const ns = 'Prismax\\Cycle\\Entity';
const types: Readonly<Partial<Record<ScalarType, string>>> = {
  String: 'string', Boolean: 'bool', Int: 'int', Float: 'float',
};
const identifier = /^[a-z_][a-z0-9_]*$/i;
const reserved = new Set(('abstract and array as bool break callable case catch class clone const continue declare default ' +
  'die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends false final ' +
  'finally float fn for foreach function global goto if implements include include_once instanceof insteadof int interface ' +
  'isset iterable list match mixed namespace never new null object or parent print private protected public readonly ' +
  'require require_once resource return self static string switch throw trait true try unset use var void while xor yield ' +
  '__halt_compiler __class__ __dir__ __file__ __function__ __line__ __method__ __namespace__ __trait__').split(' '));
const storageName = (s: string) => /^[a-z_][a-z0-9_ -]*$/i.test(s) && s.trim() === s;
const php = (s: string) => "'" + s.replace(/['\\]/g, '\\$&') + "'";
const phpHeader = ['<?php', '// ' + generatedBy(name), 'declare(strict_types=1);', ''];

function autoincrement(field: IrScalarField, isId: boolean): boolean {
  return isId && field.type === 'Int' && field.default?.kind === 'function' &&
    field.default.name === 'autoincrement' && field.default.generatedBy === 'database' && !field.default.args.length;
}

export const cycleAdapter: Adapter = {
  name,
  generate(ir, options) {
    const bag = new DiagnosticBag();
    const files: GeneratedFile[] = [];
    if ((options?.provider ?? ir.provider) !== 'sqlite' || (ir.provider !== null && ir.provider !== 'sqlite') || ir.schemas.length) {
      bag.error('CYCLE_PROVIDER', 'The first Cycle ORM adapter accepts only SQLite.');
      return { files, diagnostics: bag.items };
    }
    const tables = new Set<string>();
    const classes = new Set<string>();
    const schema = [...phpHeader, 'use Cycle\\ORM\\Mapper\\Mapper;', 'use Cycle\\ORM\\Schema;', '', 'return new Schema(['];
    for (const model of ir.models) {
      const table = model.dbName.toLowerCase();
      const cls = model.name.toLowerCase();
      const at = { model: model.name };
      if (!identifier.test(model.name) || reserved.has(cls) || classes.has(cls)) {
        bag.error('CYCLE_ENTITY_NAME', 'Invalid or ambiguous PHP class name.', at);
        continue;
      }
      if (!storageName(model.dbName) || table.startsWith('sqlite_') || tables.has(table)) {
        bag.error('CYCLE_TABLE_NAME', 'Invalid or ambiguous SQLite table name.', at);
        continue;
      }
      classes.add(cls);
      tables.add(table);
      if (model.isIgnored || model.schema !== null || model.indexes.length || model.uniques.length) {
        bag.error('CYCLE_MODEL', 'Ignored models, namespace schemas, indexes and unique constraints are not supported.', at);
      }
      const idName = model.primaryKey?.fields.length === 1 ? model.primaryKey.fields[0] : undefined;
      const id = model.fields.find((f) => f.name === idName);
      if (id?.kind !== 'scalar' || !id.isRequired || (id.type !== 'String' && id.type !== 'Int')) {
        bag.error('CYCLE_ID', 'One required String or Int primary key is required.', at);
        continue;
      }
      const source = [...phpHeader, 'namespace ' + ns + ';', '', 'class ' + model.name, '{'];
      const seen = new Set<string>();
      const columns = [];
      const casts = [];
      for (const f of model.fields) {
        const field = { ...at, field: f.name };
        if (f.kind === 'relation' || (f.kind === 'scalar' && f.isForeignKey)) {
          bag.error('CYCLE_RELATION', 'Associations and foreign keys are not supported.', field);
          continue;
        }
        if (f.kind !== 'scalar' || f.nativeType !== null || f.isList || f.isIgnored || f.isUpdatedAt || !types[f.type]) {
          bag.error('CYCLE_FIELD', 'Only non-list String, Boolean, Int and Float fields without native/updated-at semantics are supported.', field);
          continue;
        }
        const column = f.dbName.toLowerCase();
        if (!identifier.test(f.name) || f.name === 'this' || !storageName(f.dbName) || seen.has(column)) {
          bag.error('CYCLE_COLUMN_NAME', 'Invalid property name or invalid/ambiguous SQLite column name.', field);
          continue;
        }
        seen.add(column);
        const generated = autoincrement(f, f.name === idName);
        if (f.default && !generated) {
          bag.error('CYCLE_DEFAULT', 'Only a database-generated Int autoincrement ID is supported; other Prisma defaults are not silently dropped.', field);
          continue;
        }
        const type = types[f.type];
        const nullable = !f.isRequired || generated;
        source.push('    public ' + (nullable ? '?' : '') + type + ' $' + f.name + (nullable ? ' = null' : '') + ';');
        columns.push('            ' + php(f.name) + ' => ' + php(f.dbName) + ',');
        if (type !== 'string') casts.push('            ' + php(f.name) + ' => ' + php(type!) + ',');
      }
      files.push({ path: 'Entity/' + model.name + '.php', contents: [...source, '}', ''].join('\n') });
      const entity = '\\' + ns + '\\' + model.name + '::class';
      schema.push('    ' + entity + ' => [', '        Schema::ENTITY => ' + entity + ',',
        '        Schema::MAPPER => Mapper::class,', "        Schema::DATABASE => 'default',",
        '        Schema::TABLE => ' + php(model.dbName) + ',', '        Schema::PRIMARY_KEY => ' + php(id.name) + ',',
        '        Schema::COLUMNS => [', ...columns, '        ],',
        '        Schema::TYPECAST => [', ...casts, '        ],', '        Schema::RELATIONS => [],', '    ],');
    }
    files.push({ path: 'schema.php', contents: [...schema, ']);', ''].join('\n') });
    return { files: bag.items.length ? [] : files, diagnostics: bag.items };
  },
};
