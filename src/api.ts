/**
 * Public API, the same in Node.js and in a browser. Only this library's own functions and types are exported here;
 * the underlying wasm module and its types are deliberately kept internal.
 */
export { parseSchema, parseSchemaFiles, validate, validateSchemaFiles, getDmmf, getDmmfFromFiles } from './parser.js';
export { generate, generateFromFiles } from './generate.js';
export * from './core/index.js';
export type { ParseResult, ParseSuccess, ParseFailure, SchemaFile } from './parser.js';
export { SchemaError } from './errors.js';
export type { SchemaErrorCode, Diagnostic, SourceSpan, Position, Severity } from './errors.js';
export type {
  SchemaAst,
  Datasource,
  Model,
  Field,
  ScalarField,
  EnumField,
  RelationField,
  CompositeField,
  CompositeType,
  UnsupportedField,
  FieldDefault,
  Index,
  IndexType,
  Enum,
  EnumValue,
  Relation,
  RelationKind,
  RelationSide,
} from './ast.js';
export type {
  Dmmf,
  DmmfDatamodel,
  DmmfModel,
  DmmfField,
  DmmfFieldKind,
  DmmfFieldDefault,
  DmmfEnum,
  DmmfEnumValue,
  DmmfIndex,
  DmmfPrimaryKey,
  DmmfUniqueIndex,
  JsonValue,
} from './dmmf.js';
