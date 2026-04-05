import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
});
