import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDb, initDb, resetDb } from '../../db/client.js';
import { runs, results } from '../../db/schema.js';
import {
  getRecentRuns,
  getRunResults,
  resolveRunIdentifier,
  persistRunAsJson,
  buildRunSnapshot,
  getRunsDir,
} from '../repository.js';
import type { RunSnapshot } from '../types.js';

let tempDir: string;
let dbPath: string;

beforeEach(() => {
  resetDb();
  tempDir = mkdtempSync(join(tmpdir(), 'repo-test-'));
  dbPath = join(tempDir, 'test.db');
  initDb(dbPath);
});

afterEach(() => {
  resetDb();
  rmSync(tempDir, { recursive: true, force: true });
});

function insertRun(db: ReturnType<typeof getDb>, id: string, startedAt: string, status: string = 'completed') {
  db.insert(runs).values({
    id,
    startedAt,
    config: JSON.stringify({ models: [{ name: 'M1', id: 'm1', provider: 'test' }], openclawBaseUrl: 'http://test', openclawApiKey: 'key', defaults: { temperature: 0, maxTokens: 100 } }),
    status,
  }).run();
}

function insertResult(
  db: ReturnType<typeof getDb>,
  id: string,
  runId: string,
  model: string,
  taskName: string,
  score: number | null,
) {
  db.insert(results).values({
    id,
    runId,
    model,
    taskName,
    prompt: 'test prompt',
    response: 'test response',
    score,
    scoringMethod: 'exact_match',
    scoringDetails: JSON.stringify({ expected: 'x', actual: 'y', matchInfo: 'test' }),
    latencyMs: 100,
    promptTokens: 10,
    completionTokens: 20,
    createdAt: '2026-04-05T00:00:00Z',
  }).run();
}

describe('getRecentRuns', () => {
  it('returns up to 10 runs ordered by startedAt DESC', () => {
    const db = getDb(dbPath);
    for (let i = 1; i <= 12; i++) {
      insertRun(db, `run-${String(i).padStart(2, '0')}`, `2026-04-${String(i).padStart(2, '0')}T00:00:00Z`);
    }

    const recent = getRecentRuns(db);
    expect(recent).toHaveLength(10);
    expect(recent[0].id).toBe('run-12'); // most recent first
    expect(recent[9].id).toBe('run-03');
  });

  it('returns empty array with empty DB', () => {
    const db = getDb(dbPath);
    const recent = getRecentRuns(db);
    expect(recent).toEqual([]);
  });
});

describe('getRunResults', () => {
  it('returns all result rows for a run', () => {
    const db = getDb(dbPath);
    insertRun(db, 'run-1', '2026-04-01T00:00:00Z');
    insertResult(db, 'r1', 'run-1', 'M1', 'task1', 5);
    insertResult(db, 'r2', 'run-1', 'M1', 'task2', 3);

    const rows = getRunResults(db, 'run-1');
    expect(rows).toHaveLength(2);
  });

  it('returns empty array for nonexistent runId', () => {
    const db = getDb(dbPath);
    const rows = getRunResults(db, 'nonexistent');
    expect(rows).toEqual([]);
  });
});

describe('resolveRunIdentifier', () => {
  it('returns the most recent run ID for input "1"', () => {
    const db = getDb(dbPath);
    insertRun(db, 'oldest', '2026-04-01T00:00:00Z');
    insertRun(db, 'newest', '2026-04-05T00:00:00Z');

    const id = resolveRunIdentifier(db, '1');
    expect(id).toBe('newest');
  });

  it('returns the 3rd most recent run ID for input "3"', () => {
    const db = getDb(dbPath);
    insertRun(db, 'r1', '2026-04-01T00:00:00Z');
    insertRun(db, 'r2', '2026-04-02T00:00:00Z');
    insertRun(db, 'r3', '2026-04-03T00:00:00Z');

    const id = resolveRunIdentifier(db, '3');
    expect(id).toBe('r1');
  });

  it('returns exact ID when given a full UUID-like string', () => {
    const db = getDb(dbPath);
    insertRun(db, 'abc123-def456-ghi789', '2026-04-01T00:00:00Z');

    const id = resolveRunIdentifier(db, 'abc123-def456-ghi789');
    expect(id).toBe('abc123-def456-ghi789');
  });

  it('returns null when numeric input exceeds available runs', () => {
    const db = getDb(dbPath);
    insertRun(db, 'r1', '2026-04-01T00:00:00Z');

    const id = resolveRunIdentifier(db, '999');
    expect(id).toBeNull();
  });

  it('returns null for nonexistent UUID', () => {
    const db = getDb(dbPath);
    const id = resolveRunIdentifier(db, 'does-not-exist');
    expect(id).toBeNull();
  });
});

describe('getRunsDir', () => {
  it('creates runs/ subdirectory inside provided base', () => {
    const dir = getRunsDir(tempDir);
    expect(dir).toBe(join(tempDir, 'runs'));
    expect(existsSync(dir)).toBe(true);
  });
});

describe('persistRunAsJson', () => {
  it('writes file with {date}_{shortId}.json pattern', () => {
    const snapshot: RunSnapshot = {
      id: 'abcdef12-3456-7890-abcd-ef1234567890',
      timestamp: '2026-04-05T12:00:00Z',
      status: 'completed',
      config: {
        models: [{ name: 'M1', id: 'm1', provider: 'test' }],
        parameters: { temperature: 0, maxTokens: 100 },
        openclawBaseUrl: 'http://test',
      },
      tasks: [],
      results: [],
      summary: { perModel: {}, perCategory: {} },
    };

    const filepath = persistRunAsJson(snapshot, tempDir);
    expect(filepath).toContain('2026-04-05_abcdef12.json');
    expect(existsSync(filepath)).toBe(true);
  });

  it('file contents parse as valid RunSnapshot JSON', () => {
    const snapshot: RunSnapshot = {
      id: 'test1234-5678-9abc-def0-123456789abc',
      timestamp: '2026-04-05T12:00:00Z',
      status: 'completed',
      config: {
        models: [{ name: 'M1', id: 'm1', provider: 'test' }],
        parameters: { temperature: 0, maxTokens: 100 },
        openclawBaseUrl: 'http://test',
      },
      tasks: [{ name: 't1', category: 'reasoning', prompt: 'test', scoringMethod: 'exact_match' }],
      results: [{
        model: 'M1', taskName: 't1', category: 'reasoning', score: 5,
        response: 'ok', scoringMethod: 'exact_match', scoringDetails: null,
        latencyMs: 100, promptTokens: 10, completionTokens: 20,
      }],
      summary: {
        perModel: { M1: { meanScore: 5, tasksCompleted: 1, tasksFailed: 0 } },
        perCategory: { reasoning: { M1: 5 } },
      },
    };

    const filepath = persistRunAsJson(snapshot, tempDir);
    const parsed = JSON.parse(readFileSync(filepath, 'utf-8'));
    expect(parsed.id).toBe(snapshot.id);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.summary.perModel.M1.meanScore).toBe(5);
  });
});

describe('buildRunSnapshot', () => {
  it('assembles RunSnapshot from DB data and task definitions', () => {
    const runRow = {
      id: 'snap-run-1',
      startedAt: '2026-04-05T00:00:00Z',
      config: JSON.stringify({
        models: [{ name: 'M1', id: 'm1', provider: 'test' }],
        openclawBaseUrl: 'http://test',
        openclawApiKey: 'key',
        defaults: { temperature: 0, maxTokens: 100 },
      }),
      status: 'completed',
    };

    const resultRows = [
      {
        model: 'M1', taskName: 'task1', score: 5 as number | null, response: 'good',
        scoringMethod: 'exact_match' as string | null,
        scoringDetails: JSON.stringify({ expected: 'good', actual: 'good', matchInfo: 'match' }) as string | null,
        latencyMs: 50 as number | null, promptTokens: 10 as number | null, completionTokens: 20 as number | null,
      },
      {
        model: 'M1', taskName: 'task2', score: null as number | null, response: 'error',
        scoringMethod: null as string | null, scoringDetails: null as string | null,
        latencyMs: null as number | null, promptTokens: null as number | null, completionTokens: null as number | null,
      },
    ];

    const tasks = [
      { name: 'task1', category: 'reasoning' as const, prompt: 'test1', scoring_method: 'exact_match' as const, expected_output: 'good' },
      { name: 'task2', category: 'coding' as const, prompt: 'test2', scoring_method: 'exact_match' as const, expected_output: 'x' },
    ];

    const snapshot = buildRunSnapshot(runRow, resultRows, tasks);
    expect(snapshot.id).toBe('snap-run-1');
    expect(snapshot.status).toBe('completed');
    expect(snapshot.results).toHaveLength(2);
    expect(snapshot.summary.perModel.M1.tasksCompleted).toBe(1);
    expect(snapshot.summary.perModel.M1.tasksFailed).toBe(1);
    expect(snapshot.summary.perModel.M1.meanScore).toBe(5);
    expect(snapshot.summary.perCategory.reasoning?.M1).toBe(5);
    expect(snapshot.summary.perCategory.coding?.M1).toBeNull();
  });
});
