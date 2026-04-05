import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { sql } from 'drizzle-orm';
import * as schema from './schema.js';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, existsSync } from 'node:fs';

let db: ReturnType<typeof drizzle> | null = null;

export function getDbPath(): string {
  const dir = join(homedir(), '.llm-bench');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return join(dir, 'data.db');
}

export function getDb(dbPath?: string): ReturnType<typeof drizzle> {
  if (db) return db;
  const path = dbPath ?? getDbPath();
  const sqlite = new Database(path);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  db = drizzle(sqlite, { schema });
  return db;
}

export function initDb(dbPath?: string): void {
  const d = getDb(dbPath);
  d.run(sql`CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    config TEXT NOT NULL,
    status TEXT NOT NULL
  )`);
  d.run(sql`CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL REFERENCES runs(id),
    model TEXT NOT NULL,
    task_name TEXT NOT NULL,
    prompt TEXT NOT NULL,
    response TEXT NOT NULL,
    score REAL,
    scoring_method TEXT,
    scoring_details TEXT,
    latency_ms INTEGER,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    created_at TEXT NOT NULL
  )`);
}

export function resetDb(): void {
  db = null;
}
