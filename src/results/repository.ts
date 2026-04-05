import { desc, eq } from 'drizzle-orm';
import { runs, results } from '../db/schema.js';
import { getDb } from '../db/client.js';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { RunSnapshot } from './types.js';
import type { Task } from '../tasks/schema.js';

/**
 * Fetch recent runs ordered by startedAt DESC.
 */
export function getRecentRuns(db: ReturnType<typeof getDb>, limit: number = 10) {
  return db.select().from(runs).orderBy(desc(runs.startedAt)).limit(limit).all();
}

/**
 * Fetch all result rows for a specific run.
 */
export function getRunResults(db: ReturnType<typeof getDb>, runId: string) {
  return db.select().from(results).where(eq(results.runId, runId)).all();
}

/**
 * Resolve a user-supplied run identifier to an actual run ID.
 * - Numeric input (e.g. "1") maps to the Nth most recent run (1 = most recent).
 * - Non-numeric input is treated as a direct run ID lookup.
 * Returns null if the run cannot be found.
 */
export function resolveRunIdentifier(db: ReturnType<typeof getDb>, input: string): string | null {
  const parsed = parseInt(input, 10);

  if (!isNaN(parsed) && parsed > 0 && String(parsed) === input) {
    // Numeric: fetch N most recent runs, return the Nth one
    const recentRuns = getRecentRuns(db, parsed);
    return recentRuns[parsed - 1]?.id ?? null;
  }

  // Direct ID lookup -- uses parameterized query via eq() (T-04-01 mitigation)
  const rows = db.select().from(runs).where(eq(runs.id, input)).all();
  return rows[0]?.id ?? null;
}

/**
 * Get or create the runs directory for JSON persistence.
 * Default: ~/.llm-bench/runs/
 */
export function getRunsDir(baseDir?: string): string {
  const dir = baseDir
    ? join(baseDir, 'runs')
    : join(homedir(), '.llm-bench', 'runs');

  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  return dir;
}

/**
 * Persist a RunSnapshot as a JSON file.
 * Filename pattern: {date}_{shortId}.json (T-04-02: only DB UUID slice in filename)
 * Returns the full filepath.
 */
export function persistRunAsJson(snapshot: RunSnapshot, baseDir?: string): string {
  const dir = getRunsDir(baseDir);
  const date = snapshot.timestamp.split('T')[0];
  const shortId = snapshot.id.slice(0, 8);
  const filename = `${date}_${shortId}.json`;
  const filepath = join(dir, filename);

  writeFileSync(filepath, JSON.stringify(snapshot, null, 2), 'utf-8');

  return filepath;
}

/**
 * Build a self-contained RunSnapshot from DB data and task definitions.
 */
export function buildRunSnapshot(
  runRow: { id: string; startedAt: string; config: string; status: string },
  resultRows: Array<{
    model: string;
    taskName: string;
    score: number | null;
    response: string;
    scoringMethod: string | null;
    scoringDetails: string | null;
    latencyMs: number | null;
    promptTokens: number | null;
    completionTokens: number | null;
  }>,
  tasks: Task[],
): RunSnapshot {
  // Parse config with fallback
  let config: {
    models: Array<{ name: string; id: string; provider: string }>;
    openclawBaseUrl: string;
    defaults: { temperature: number; maxTokens: number };
  };

  try {
    config = JSON.parse(runRow.config);
  } catch {
    config = {
      models: [],
      openclawBaseUrl: '',
      defaults: { temperature: 0, maxTokens: 0 },
    };
  }

  // Build task name -> category map
  const taskCategoryMap = new Map<string, string>();
  for (const task of tasks) {
    taskCategoryMap.set(task.name, task.category);
  }

  // Build results array with category info
  const snapshotResults = resultRows.map(row => {
    let scoringDetails: Record<string, unknown> | null = null;
    if (row.scoringDetails) {
      try {
        scoringDetails = JSON.parse(row.scoringDetails);
      } catch {
        scoringDetails = null;
      }
    }

    return {
      model: row.model,
      taskName: row.taskName,
      category: taskCategoryMap.get(row.taskName) ?? 'unknown',
      score: row.score,
      response: row.response,
      scoringMethod: row.scoringMethod,
      scoringDetails,
      latencyMs: row.latencyMs,
      promptTokens: row.promptTokens,
      completionTokens: row.completionTokens,
    };
  });

  // Compute perModel summary
  const perModel: Record<string, { meanScore: number; tasksCompleted: number; tasksFailed: number }> = {};
  const modelGroups = new Map<string, Array<number | null>>();

  for (const r of resultRows) {
    if (!modelGroups.has(r.model)) {
      modelGroups.set(r.model, []);
    }
    modelGroups.get(r.model)!.push(r.score);
  }

  for (const [model, scores] of modelGroups) {
    const nonNull = scores.filter((s): s is number => s !== null);
    const nullCount = scores.length - nonNull.length;
    perModel[model] = {
      meanScore: nonNull.length > 0 ? Math.round((nonNull.reduce((a, b) => a + b, 0) / nonNull.length) * 10) / 10 : 0,
      tasksCompleted: nonNull.length,
      tasksFailed: nullCount,
    };
  }

  // Compute perCategory summary
  const perCategory: Record<string, Record<string, number | null>> = {};
  const categoryModelScores = new Map<string, Map<string, number[]>>();

  for (const r of resultRows) {
    const category = taskCategoryMap.get(r.taskName) ?? 'unknown';
    if (!categoryModelScores.has(category)) {
      categoryModelScores.set(category, new Map());
    }
    const modelMap = categoryModelScores.get(category)!;
    if (!modelMap.has(r.model)) {
      modelMap.set(r.model, []);
    }
    if (r.score !== null) {
      modelMap.get(r.model)!.push(r.score);
    }
  }

  for (const [category, modelMap] of categoryModelScores) {
    perCategory[category] = {};
    // Also account for models that had all-null scores
    const allModels = new Set<string>();
    for (const r of resultRows) {
      if ((taskCategoryMap.get(r.taskName) ?? 'unknown') === category) {
        allModels.add(r.model);
      }
    }
    for (const model of allModels) {
      const scores = modelMap.get(model) ?? [];
      perCategory[category][model] = scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
        : null;
    }
  }

  // Build task list from task definitions
  const snapshotTasks = tasks.map(t => ({
    name: t.name,
    category: t.category,
    prompt: t.prompt,
    scoringMethod: t.scoring_method,
  }));

  return {
    id: runRow.id,
    timestamp: runRow.startedAt,
    status: runRow.status as 'completed' | 'partial' | 'failed',
    config: {
      models: config.models ?? [],
      parameters: config.defaults ?? { temperature: 0, maxTokens: 0 },
      openclawBaseUrl: config.openclawBaseUrl ?? '',
    },
    tasks: snapshotTasks,
    results: snapshotResults,
    summary: { perModel, perCategory },
  };
}
