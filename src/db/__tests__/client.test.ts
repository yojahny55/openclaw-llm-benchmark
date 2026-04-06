import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { getDb, initDb, resetDb } from '../client.js';
import { runs, results } from '../schema.js';
import { eq } from 'drizzle-orm';

describe('Database client', () => {
  let tempDir: string;
  let dbPath: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'llm-bench-test-'));
    dbPath = join(tempDir, 'test.db');
  });

  afterEach(() => {
    resetDb();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('initDb() creates the database file and both tables', () => {
    initDb(dbPath);
    const db = getDb(dbPath);

    // Verify tables exist by querying them (would throw if not exist)
    const allRuns = db.select().from(runs).all();
    const allResults = db.select().from(results).all();

    expect(allRuns).toEqual([]);
    expect(allResults).toEqual([]);
  });

  it('can insert a run record and read it back with matching fields', () => {
    initDb(dbPath);
    const db = getDb(dbPath);

    const runId = 'test-run-001';
    const startedAt = new Date().toISOString();

    db.insert(runs).values({
      id: runId,
      startedAt,
      config: JSON.stringify({ models: [] }),
      status: 'running',
    }).run();

    const found = db.select().from(runs).where(eq(runs.id, runId)).all();
    expect(found).toHaveLength(1);
    expect(found[0].id).toBe(runId);
    expect(found[0].startedAt).toBe(startedAt);
    expect(found[0].status).toBe('running');
    expect(found[0].config).toBe(JSON.stringify({ models: [] }));
    expect(found[0].completedAt).toBeNull();
  });

  it('can insert a result record with run_id FK and read it back', () => {
    initDb(dbPath);
    const db = getDb(dbPath);

    // Insert parent run first
    const runId = 'test-run-002';
    db.insert(runs).values({
      id: runId,
      startedAt: new Date().toISOString(),
      config: '{}',
      status: 'running',
    }).run();

    // Insert result referencing the run
    const resultId = 'test-result-001';
    const createdAt = new Date().toISOString();
    db.insert(results).values({
      id: resultId,
      runId,
      model: 'gpt-4o',
      taskName: 'test-prompt',
      prompt: 'What is 2+2?',
      response: '4',
      score: 0.95,
      latencyMs: 150,
      promptTokens: 10,
      completionTokens: 1,
      createdAt,
    }).run();

    const found = db.select().from(results).where(eq(results.id, resultId)).all();
    expect(found).toHaveLength(1);
    expect(found[0].runId).toBe(runId);
    expect(found[0].model).toBe('gpt-4o');
    expect(found[0].taskName).toBe('test-prompt');
    expect(found[0].score).toBe(0.95);
    expect(found[0].latencyMs).toBe(150);
  });

  it('results.run_id references runs.id (FK relationship enforced)', () => {
    initDb(dbPath);
    const db = getDb(dbPath);

    // Inserting a result with non-existent run_id should fail (FK violation)
    expect(() => {
      db.insert(results).values({
        id: 'orphan-result',
        runId: 'non-existent-run',
        model: 'gpt-4o',
        taskName: 'test',
        prompt: 'test',
        response: 'test',
        score: null,
        latencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        createdAt: new Date().toISOString(),
      }).run();
    }).toThrow();
  });

  it('getDb() returns the same instance on repeated calls (singleton)', () => {
    initDb(dbPath);
    const db1 = getDb(dbPath);
    const db2 = getDb(dbPath);
    expect(db1).toBe(db2);
  });

  describe('judge column migration', () => {
    it('creates tables with judge columns on fresh DB', () => {
      initDb(dbPath);
      const db = getDb(dbPath);

      // Insert a run with judge_model
      const runId = 'judge-run-001';
      db.insert(runs).values({
        id: runId,
        startedAt: new Date().toISOString(),
        config: '{}',
        status: 'running',
        judgeModel: null,
      }).run();

      const foundRun = db.select().from(runs).where(eq(runs.id, runId)).all();
      expect(foundRun[0].judgeModel).toBeNull();

      // Insert a result with judge columns
      db.insert(results).values({
        id: 'judge-result-001',
        runId,
        model: 'gpt-4o',
        taskName: 'test',
        prompt: 'test',
        response: 'test',
        score: null,
        latencyMs: 100,
        promptTokens: 10,
        completionTokens: 5,
        createdAt: new Date().toISOString(),
        judgeScore: null,
        judgeModel: null,
        judgeDetails: null,
      }).run();

      const foundResult = db.select().from(results).where(eq(results.id, 'judge-result-001')).all();
      expect(foundResult[0].judgeScore).toBeNull();
      expect(foundResult[0].judgeModel).toBeNull();
      expect(foundResult[0].judgeDetails).toBeNull();
    });

    it('adds judge columns to existing DB without judge columns (preserves old data)', () => {
      // Manually create old-schema tables (no judge columns)
      const sqlite = new Database(dbPath);
      sqlite.exec(`CREATE TABLE runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        config TEXT NOT NULL,
        status TEXT NOT NULL
      )`);
      sqlite.exec(`CREATE TABLE results (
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

      // Insert old data
      sqlite.exec(`INSERT INTO runs VALUES ('old-run', '2026-01-01', NULL, '{}', 'completed')`);
      sqlite.exec(`INSERT INTO results VALUES ('old-result', 'old-run', 'gpt-4o', 'test', 'prompt', 'response', 4.5, 'exact_match', '{}', 200, 10, 5, '2026-01-01')`);
      sqlite.close();

      // Now call initDb — should add judge columns without error
      initDb(dbPath);
      const db = getDb(dbPath);

      // Verify old data intact
      const oldRun = db.select().from(runs).where(eq(runs.id, 'old-run')).all();
      expect(oldRun).toHaveLength(1);
      expect(oldRun[0].status).toBe('completed');

      const oldResult = db.select().from(results).where(eq(results.id, 'old-result')).all();
      expect(oldResult).toHaveLength(1);
      expect(oldResult[0].score).toBe(4.5);
      expect(oldResult[0].model).toBe('gpt-4o');

      // Verify new judge columns are queryable (null for old rows)
      expect(oldRun[0].judgeModel).toBeNull();
      expect(oldResult[0].judgeScore).toBeNull();
      expect(oldResult[0].judgeModel).toBeNull();
      expect(oldResult[0].judgeDetails).toBeNull();
    });

    it('initDb() called twice is idempotent — no duplicate column error', () => {
      initDb(dbPath);
      // Second call should not throw
      expect(() => {
        resetDb();
        initDb(dbPath);
      }).not.toThrow();
    });

    it('judge columns accept null values', () => {
      initDb(dbPath);
      const db = getDb(dbPath);

      db.insert(runs).values({
        id: 'null-judge-run',
        startedAt: new Date().toISOString(),
        config: '{}',
        status: 'running',
      }).run();

      db.insert(results).values({
        id: 'null-judge-result',
        runId: 'null-judge-run',
        model: 'test-model',
        taskName: 'test',
        prompt: 'test',
        response: 'test',
        score: null,
        latencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        createdAt: new Date().toISOString(),
        judgeScore: null,
        judgeModel: null,
        judgeDetails: null,
      }).run();

      const found = db.select().from(results).where(eq(results.id, 'null-judge-result')).all();
      expect(found[0].judgeScore).toBeNull();
      expect(found[0].judgeModel).toBeNull();
      expect(found[0].judgeDetails).toBeNull();
    });

    it('judge columns accept real values and read back correctly', () => {
      initDb(dbPath);
      const db = getDb(dbPath);

      db.insert(runs).values({
        id: 'scored-judge-run',
        startedAt: new Date().toISOString(),
        config: '{}',
        status: 'completed',
        judgeModel: 'gpt-4o',
      }).run();

      db.insert(results).values({
        id: 'scored-judge-result',
        runId: 'scored-judge-run',
        model: 'test-model',
        taskName: 'test',
        prompt: 'What is 2+2?',
        response: '4',
        score: 5.0,
        latencyMs: 150,
        promptTokens: 10,
        completionTokens: 1,
        createdAt: new Date().toISOString(),
        judgeScore: 4.0,
        judgeModel: 'gpt-4o',
        judgeDetails: '{"reasoning":"good"}',
      }).run();

      const foundResult = db.select().from(results).where(eq(results.id, 'scored-judge-result')).all();
      expect(foundResult[0].judgeScore).toBe(4.0);
      expect(foundResult[0].judgeModel).toBe('gpt-4o');
      expect(foundResult[0].judgeDetails).toBe('{"reasoning":"good"}');

      const foundRun = db.select().from(runs).where(eq(runs.id, 'scored-judge-run')).all();
      expect(foundRun[0].judgeModel).toBe('gpt-4o');
    });
  });
});
