import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  role: text('role').notNull().default('user'),
  plan: text('plan').notNull().default('free'),
  aiRequestsUsed: integer('ai_requests_used').notNull().default(0),
  jobsProcessed: integer('jobs_processed').notNull().default(0),
  storageBytesUsed: integer('storage_bytes_used').notNull().default(0),
  teamName: text('team_name').default(''),
  createdAt: timestamp('created_at').defaultNow(),
  lastActiveAt: timestamp('last_active_at').defaultNow(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  fileKey: text('file_key').notNull().unique(),
  name: text('name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  pageCount: integer('page_count').notNull().default(0),
  status: text('status').notNull().default('ready'),
  sourceTool: text('source_tool').notNull().default('upload'),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const processingJobs = pgTable('processing_jobs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  toolId: text('tool_id').notNull(),
  toolName: text('tool_name').notNull(),
  inputFileNames: text('input_file_names').notNull(),
  outputFileName: text('output_file_name').default(''),
  outputFileKey: text('output_file_key').default(''),
  inputBytes: integer('input_bytes').notNull().default(0),
  outputBytes: integer('output_bytes').notNull().default(0),
  durationMs: integer('duration_ms').notNull().default(0),
  status: text('status').notNull().default('completed'),
  errorMessage: text('error_message').default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const aiInteractions = pgTable('ai_interactions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  documentName: text('document_name').notNull(),
  action: text('action').notNull(),
  model: text('model').notNull(),
  promptPreview: text('prompt_preview').notNull(),
  tokensApprox: integer('tokens_approx').notNull().default(0),
  status: text('status').notNull().default('completed'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: text('setting_value').notNull(),
  updatedBy: text('updated_by').default('system'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  level: text('level').notNull().default('info'),
  event: text('event').notNull(),
  actorUid: text('actor_uid').default(''),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});
