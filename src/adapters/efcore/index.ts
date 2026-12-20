import { DiagnosticBag, type Adapter } from '../../core/adapter.js';
import { generatedBy } from '../shared.js';

const name = 'efcore';
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const storage = /^[A-Za-z_][A-Za-z0-9_ -]*$/;
const scalars = new Map([['Int', 'int'], ['BigInt', 'long'], ['Float', 'double'], ['Boolean', 'bool'], ['String', 'string'], ['Bytes', 'byte[]']]);
const q = JSON.stringify;
export const efcoreAdapter: Adapter = { name, generate(ir, options) {
  const bag = new DiagnosticBag();
  if ((options?.provider ?? ir.provider) !== 'sqlite' || (ir.provider !== null && ir.provider !== 'sqlite') || ir.schemas.length) {
    bag.error('EFCORE_PROVIDER', 'EF Core generation currently supports SQLite only.');
  }
  const classes: string[] = [], mappings: string[] = [];
  const tables = new Set<string>();
  for (const model of ir.models) {
    const at = {model: model.name};
    const ids = model.primaryKey?.fields ?? [];
    if (!identifier.test(model.name) || model.isIgnored || model.schema !== null || !storage.test(model.dbName)
       || model.dbName.toLowerCase().startsWith('sqlite_') || tables.has(model.dbName.toLowerCase())
       || ids.length !== 1 || model.uniques.length || model.indexes.length) {
      bag.error('EFCORE_MODEL', 'Requires a portable table and single primary key, without indexes, ignored models or namespaces.', at);
      continue;
    }
    tables.add(model.dbName.toLowerCase());
    const entity = 'Entity_' + model.name;
    const props: string[] = [], bindings: string[] = [];
    const columns = new Set<string>();
    for (const field of model.fields) {
      const isId = ids.includes(field.name);
      const type = field.kind === 'scalar' ? scalars.get(field.type) : undefined;
      if (field.kind !== 'scalar' || type === undefined || !identifier.test(field.name) || !storage.test(field.dbName)
          || field.nativeType !== null || field.isIgnored || field.isList || field.isForeignKey || field.isUpdatedAt
          || columns.has(field.dbName.toLowerCase()) || (isId && (!field.isRequired || !['int','long','string'].includes(type)))) {
        bag.error('EFCORE_FIELD', 'Unsupported field, column name, relationship, or primary-key type.', {...at, field: field.name});
        continue;
      }
      columns.add(field.dbName.toLowerCase());
      const identity = isId && (type === 'int' || type === 'long') && field.default?.kind === 'function'
        && field.default.name === 'autoincrement' && field.default.generatedBy === 'database' && field.default.args.length === 0;
      if (field.default !== null && !identity) {
        bag.error('EFCORE_DEFAULT', 'Only an integer primary-key identity default is supported.', {...at, field: field.name});
        continue;
      }
      const prop = 'Field_' + field.name;
      const ref = type === 'string' || type === 'byte[]';
      props.push('    public ' + type + (field.isRequired ? '' : '?') + ' ' + prop + ' { get; set; }'
        + (ref && field.isRequired ? ' = null!;' : ''));
      bindings.push('            entity.Property(x => x.' + prop + ').HasColumnName(' + q(field.dbName) + ')'
        + (field.isRequired ? '.IsRequired()' : '.IsRequired(false)') + (identity ? '.ValueGeneratedOnAdd()' : '.ValueGeneratedNever()') + ';');
    }
    classes.push('public sealed class ' + entity + '\n{\n' + props.join('\n') + '\n}');
    mappings.push('        modelBuilder.Entity<' + entity + '>(entity =>\n        {\n'
      + '            entity.ToTable(' + q(model.dbName) + ');\n'
      + '            entity.HasKey(x => x.Field_' + ids[0] + ');\n' + bindings.join('\n') + '\n        });');
  }
  if (!ir.models.length) bag.error('EFCORE_EMPTY', 'No SQLite models to emit.');
  const contents = '// ' + generatedBy(name) + '\n#nullable enable\nusing Microsoft.EntityFrameworkCore;\n\nnamespace Prismax.Generated;\n\n'
    + classes.join('\n\n') + '\n\npublic sealed class PrismaxContext(DbContextOptions<PrismaxContext> options) : DbContext(options)\n{\n'
    + '    protected override void OnModelCreating(ModelBuilder modelBuilder)\n    {\n' + mappings.join('\n') + '\n    }\n}\n';
  return {files: bag.items.length ? [] : [{path: 'PrismaxContext.cs', contents}], diagnostics: bag.items};
}};
