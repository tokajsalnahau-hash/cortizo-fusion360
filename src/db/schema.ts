import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cadProjects = pgTable('cad_projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  clientName: text('client_name').notNull().default(''),
  paramsJson: text('params_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiAuditLogs = pgTable('ai_audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind').notNull(),
  model: text('model').notNull(),
  promptSummary: text('prompt_summary').notNull(),
  resultSummary: text('result_summary').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const engineeringNotes = pgTable('engineering_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('general'),
  sourceTranscript: text('source_transcript').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  projects: many(cadProjects),
  audits: many(aiAuditLogs),
  notes: many(engineeringNotes),
}));

export const cadProjectsRelations = relations(cadProjects, ({ one }) => ({
  owner: one(users, {
    fields: [cadProjects.userId],
    references: [users.id],
  }),
}));

export const aiAuditLogsRelations = relations(aiAuditLogs, ({ one }) => ({
  owner: one(users, {
    fields: [aiAuditLogs.userId],
    references: [users.id],
  }),
}));

export const engineeringNotesRelations = relations(engineeringNotes, ({ one }) => ({
  owner: one(users, {
    fields: [engineeringNotes.userId],
    references: [users.id],
  }),
}));
