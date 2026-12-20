import { DiagnosticBag, type Adapter } from '../../core/adapter.js';
import { generatedBy } from '../shared.js';

const name = 'mongoid';
const scalar = new Map([['String', 'String'], ['Boolean', 'Mongoid::Boolean'], ['Float', 'Float']]);
const reserved = new Set(['id', 'save', 'update', 'delete', 'destroy', 'reload', 'attributes', 'class', 'type', 'methods', 'errors', 'send', 'display']);
const modelName = /^[A-Za-z][A-Za-z0-9_]*$/;
const attr = /^[a-z][a-z0-9_]*$/;
const collection = /^[A-Za-z][A-Za-z0-9_-]*$/;
export const mongoidAdapter: Adapter = { name, generate(ir, options) {
  const bag = new DiagnosticBag();
  if ((options?.provider ?? ir.provider) !== 'mongodb' || (ir.provider !== null && ir.provider !== 'mongodb')
      || ir.enums.length || ir.relations.length || ir.schemas.length || !ir.models.length) {
    bag.error('MONGOID_SCHEMA', 'Only standalone MongoDB documents are supported.');
  }
  const out = ['# ' + generatedBy(name), 'require "mongoid"', '', 'module PrismaxGenerated'];
  const seen = new Set<string>();
  for (const model of ir.models) {
    const at = { model: model.name };
    const id = model.fields.find(f => f.name === 'id');
    if (!modelName.test(model.name) || !collection.test(model.dbName) || seen.has(model.dbName)
        || model.isIgnored || model.schema !== null || model.indexes.length || model.uniques.length
        || model.primaryKey?.fields.length !== 1 || model.primaryKey.fields[0] !== 'id'
        || id?.kind !== 'scalar' || id.dbName !== '_id' || !id.isRequired || id.isList
        || id.isUpdatedAt || id.isIgnored || id.isForeignKey || id.type !== 'String'
        || id.nativeType?.name !== 'ObjectId' || id.nativeType.args.length !== 0
        || id.default?.kind !== 'function' || id.default.name !== 'auto' || id.default.args.length !== 0) {
      bag.error('MONGOID_MODEL', 'Only standalone mapped collections with a automatic BSON ObjectId key are supported.', at);
      continue;
    }
    seen.add(model.dbName);
    out.push('  class Document_' + model.name, '    include Mongoid::Document',
      '    store_in collection: ' + JSON.stringify(model.dbName),
      '    # Mongoid supplies the automatic BSON ObjectId _id.');
    const columns = new Set<string>();
    for (const field of model.fields) {
      if (field.name === 'id') continue;
      const type = field.kind === 'scalar' ? scalar.get(field.type) : undefined;
      if (type === undefined || field.kind !== 'scalar' || field.nativeType !== null || field.isList || field.isIgnored
          || field.isUpdatedAt || field.isForeignKey || field.default !== null || !modelName.test(field.name)
          || !attr.test(field.dbName) || reserved.has(field.dbName) || field.dbName.startsWith('field_')
          || columns.has(field.dbName)) {
        bag.error('MONGOID_FIELD', 'Unsupported type, default, index, or field mapping.', {...at, field: field.name});
        continue;
      }
      columns.add(field.dbName);
      out.push('    field :' + field.dbName + ', as: :field_' + field.name + ', type: ' + type);
      if (field.isRequired) out.push('    validates :field_' + field.name + ', exclusion: { in: [nil] }');
    }
    out.push('  end');
  }
  out.push('end', '');
  return { files: bag.items.length ? [] : [{path:'models.rb', contents:out.join('\n')}], diagnostics:bag.items };
}};
