import { check, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { Library } from '@/lib/study';

// A library is versioned as one document, both here and in the private GitHub repository.
export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  seat: integer('seat').unique(),
  name: text('name').notNull().default('Гость'),
  login: text('login').unique(),
  passwordHash: text('password_hash'),
  library: jsonb('library').$type<Library>().notNull(),
  revision: integer('revision').notNull().default(0),
  githubRevision: integer('github_revision').notNull().default(-1),
  vaultKey: text('vault_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('four_profiles', sql`${t.seat} is null or ${t.seat} between 1 and 4`),
  check('profile_credentials', sql`(${t.seat} is null and ${t.login} is null and ${t.passwordHash} is null) or (${t.seat} is not null and ${t.login} is not null and ${t.passwordHash} is not null)`),
]);

export const sessions = pgTable('sessions', {
  digest: text('digest').primaryKey(),
  profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'cascade' }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, t => [index('sessions_by_profile').on(t.profileId)]);

export type Profile = typeof profiles.$inferSelect;
