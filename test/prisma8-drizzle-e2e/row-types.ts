// Type-only structural reference for the externally generated Drizzle module.
import { PgSchema, serial, text } from 'drizzle-orm/pg-core';

export const userTable = new PgSchema('public').table('drizzle_users', {
  id: serial('user_id').notNull(),
  email: text('email_addr').notNull(),
  label: text('label'),
});
