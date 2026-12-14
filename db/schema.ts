import { boolean, date, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export const workspaceKind = pgEnum('workspace_kind', ['career', 'company']);
export const contactKind = pgEnum('contact_kind', ['team', 'client']);
export const taskStatus = pgEnum('task_status', ['todo', 'in-progress', 'done']);
export const priority = pgEnum('priority', ['low', 'normal', 'high']);

export const owners = pgTable('owners', {
  id: uuid('id').primaryKey(), singleton: boolean('singleton').notNull().default(true), displayName: text('display_name').notNull(), timezone: text('timezone').notNull().default('Africa/Lagos'), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({ singletonUnique: unique('owners_singleton_unique').on(table.singleton) }));

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey(), ownerId: uuid('owner_id').notNull().references(() => owners.id), kind: workspaceKind('kind').notNull(), name: text('name').notNull(), revision: integer('revision').notNull().default(1), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({ ownerKindUnique: unique('workspaces_owner_kind_unique').on(table.ownerId, table.kind) }));

export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey(), ownerId: uuid('owner_id').notNull().references(() => owners.id), workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id), kind: contactKind('kind').notNull(), name: text('name').notNull(), email: text('email'), notes: text('notes').notNull().default(''), revision: integer('revision').notNull().default(1), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey(), ownerId: uuid('owner_id').notNull().references(() => owners.id), workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id), title: text('title').notNull(), notes: text('notes').notNull().default(''), status: taskStatus('status').notNull().default('todo'), priority: priority('priority').notNull().default('normal'), dueDate: date('due_date'), relatedContactId: uuid('related_contact_id').references(() => contacts.id, { onDelete: 'set null' }), revision: integer('revision').notNull().default(1), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateProfiles = pgTable('candidate_profiles', {
  ownerId: uuid('owner_id').primaryKey().references(() => owners.id), focus: text('focus').notNull().default(''), preferences: jsonb('preferences').notNull().default({}), revision: integer('revision').notNull().default(1), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  payload: jsonb('payload').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const appRecords = pgTable('app_records', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  payload: jsonb('payload').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
