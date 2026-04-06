import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const runs = sqliteTable('runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  completedAt: text('completed_at'),
  config: text('config').notNull(),
  status: text('status').notNull(),
  judgeModel: text('judge_model'),
});

export const results = sqliteTable('results', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull().references(() => runs.id),
  model: text('model').notNull(),
  taskName: text('task_name').notNull(),
  prompt: text('prompt').notNull(),
  response: text('response').notNull(),
  score: real('score'),
  scoringMethod: text('scoring_method'),
  scoringDetails: text('scoring_details'),
  latencyMs: integer('latency_ms'),
  promptTokens: integer('prompt_tokens'),
  completionTokens: integer('completion_tokens'),
  createdAt: text('created_at').notNull(),
  judgeScore: real('judge_score'),
  judgeModel: text('judge_model'),
  judgeDetails: text('judge_details'),
});
