/** Built-in adapters by name, as used by the CLI. */
import type { Adapter } from '../core/adapter.js';
import { doctrineAdapter } from './doctrine/index.js';
import { dieselAdapter } from './diesel/index.js';
import { sqlalchemyAdapter } from './sqlalchemy/index.js';

export const adapters: Readonly<Record<string, Adapter>> = {
  doctrine: doctrineAdapter,
  diesel: dieselAdapter,
  sqlalchemy: sqlalchemyAdapter,
};
