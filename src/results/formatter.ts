import Table from 'cli-table3';
import chalk from 'chalk';
import type { RunListEntry, CategoryRollup } from './types.js';

/**
 * Format a score as a colored "X/5" string.
 * - 5: green
 * - 3-4: yellow
 * - 0-2: red
 * - null: gray "--"
 */
export function formatScore(score: number | null): string {
  if (score === null) return chalk.gray('--');

  const label = Number.isInteger(score) ? `${score}/5` : `${score}/5`;

  if (score === 5) return chalk.green(label);
  if (score >= 3) return chalk.yellow(label);
  return chalk.red(label);
}

/**
 * Truncate a response string to maxLength, appending "..." if truncated.
 */
export function truncateResponse(response: string, maxLength: number = 200): string {
  if (response.length <= maxLength) return response;
  return response.slice(0, maxLength) + '...';
}

/**
 * Build an ASCII comparison table with models as columns and tasks as rows.
 * Includes an "Overall" row at the bottom with mean per model.
 */
export function buildComparisonTable(
  models: string[],
  taskResults: Map<string, Map<string, number | null>>,
  judgeResults?: Map<string, Map<string, number | null>>,
): string {
  const hasJudge = judgeResults !== undefined && judgeResults.size > 0;

  const head = hasJudge
    ? [chalk.bold('Task'), ...models.flatMap(m => [chalk.bold(m + '\nDet'), chalk.bold(m + '\nJudge')])]
    : [chalk.bold('Task'), ...models.map(m => chalk.bold(m))];

  const table = new Table({
    head,
    style: { head: [] },
  });

  const modelSums = new Map<string, { total: number; count: number }>();
  const judgeSums = new Map<string, { total: number; count: number }>();
  for (const m of models) {
    modelSums.set(m, { total: 0, count: 0 });
    judgeSums.set(m, { total: 0, count: 0 });
  }

  for (const [taskName, modelScores] of taskResults) {
    const cells: string[] = [];
    for (const m of models) {
      const score = modelScores.get(m) ?? null;
      if (score !== null) {
        const sums = modelSums.get(m)!;
        sums.total += score;
        sums.count += 1;
      }
      cells.push(formatScore(score));

      if (hasJudge) {
        const judgeModelScores = judgeResults!.get(taskName);
        const judgeScore = judgeModelScores?.get(m) ?? null;
        if (judgeScore !== null) {
          const js = judgeSums.get(m)!;
          js.total += judgeScore;
          js.count += 1;
        }
        cells.push(formatScore(judgeScore));
      }
    }
    table.push([taskName, ...cells]);
  }

  // Overall row with means
  const overallCells: string[] = [];
  for (const m of models) {
    const sums = modelSums.get(m)!;
    const detMean = sums.count === 0 ? null : Math.round((sums.total / sums.count) * 10) / 10;
    overallCells.push(formatScore(detMean));

    if (hasJudge) {
      const js = judgeSums.get(m)!;
      const judgeMean = js.count === 0 ? null : Math.round((js.total / js.count) * 10) / 10;
      overallCells.push(formatScore(judgeMean));
    }
  }
  table.push([chalk.bold('Overall'), ...overallCells]);

  return table.toString();
}

/**
 * Build a category summary table showing mean per category per model.
 * Each category row shows "CategoryName (N tasks)".
 * Includes an "Overall" row with overall mean per model.
 */
export function buildCategorySummary(rollups: CategoryRollup[], models: string[]): string {
  const hasJudge = rollups.some(r => r.judgeScores !== undefined);

  const head = hasJudge
    ? [chalk.bold('Category'), ...models.flatMap(m => [chalk.bold(m + '\nDet'), chalk.bold(m + '\nJudge')])]
    : [chalk.bold('Category'), ...models.map(m => chalk.bold(m))];

  const table = new Table({
    head,
    style: { head: [] },
  });

  const modelSums = new Map<string, { total: number; count: number }>();
  const judgeSums = new Map<string, { total: number; count: number }>();
  for (const m of models) {
    modelSums.set(m, { total: 0, count: 0 });
    judgeSums.set(m, { total: 0, count: 0 });
  }

  for (const rollup of rollups) {
    const cells: string[] = [];
    for (const m of models) {
      const score = rollup.scores.get(m) ?? null;
      if (score !== null) {
        const sums = modelSums.get(m)!;
        sums.total += score;
        sums.count += 1;
      }
      cells.push(formatScore(score));

      if (hasJudge) {
        const judgeScore = rollup.judgeScores?.get(m) ?? null;
        if (judgeScore !== null) {
          const js = judgeSums.get(m)!;
          js.total += judgeScore;
          js.count += 1;
        }
        cells.push(formatScore(judgeScore));
      }
    }
    table.push([
      `${rollup.category} (${rollup.taskCount} task${rollup.taskCount === 1 ? '' : 's'})`,
      ...cells,
    ]);
  }

  // Overall row
  const overallCells: string[] = [];
  for (const m of models) {
    const sums = modelSums.get(m)!;
    const detMean = sums.count === 0 ? null : Math.round((sums.total / sums.count) * 10) / 10;
    overallCells.push(formatScore(detMean));

    if (hasJudge) {
      const js = judgeSums.get(m)!;
      const judgeMean = js.count === 0 ? null : Math.round((js.total / js.count) * 10) / 10;
      overallCells.push(formatScore(judgeMean));
    }
  }
  table.push([chalk.bold('Overall'), ...overallCells]);

  return table.toString();
}

/**
 * Compute category rollups from per-task results.
 * Groups tasks by category using the provided map, computing mean of non-null scores per model.
 */
export function computeCategoryRollups(
  models: string[],
  taskResults: Map<string, Map<string, number | null>>,
  taskCategoryMap: Map<string, string>,
  judgeResults?: Map<string, Map<string, number | null>>,
): CategoryRollup[] {
  // Group tasks by category
  const categories = new Map<string, string[]>(); // category -> task names
  for (const [taskName] of taskResults) {
    const category = taskCategoryMap.get(taskName) ?? 'unknown';
    if (!categories.has(category)) {
      categories.set(category, []);
    }
    categories.get(category)!.push(taskName);
  }

  const rollups: CategoryRollup[] = [];

  for (const [category, taskNames] of categories) {
    const scores = new Map<string, number | null>();
    const judgeScoreMap = judgeResults ? new Map<string, number | null>() : undefined;

    for (const model of models) {
      let total = 0;
      let count = 0;

      for (const taskName of taskNames) {
        const modelScores = taskResults.get(taskName);
        const score = modelScores?.get(model) ?? null;
        if (score !== null) {
          total += score;
          count += 1;
        }
      }

      scores.set(model, count > 0 ? Math.round((total / count) * 10) / 10 : null);

      // Compute judge score averages if judgeResults provided
      if (judgeResults && judgeScoreMap) {
        let jTotal = 0;
        let jCount = 0;

        for (const taskName of taskNames) {
          const judgeModelScores = judgeResults.get(taskName);
          const jScore = judgeModelScores?.get(model) ?? null;
          if (jScore !== null) {
            jTotal += jScore;
            jCount += 1;
          }
        }

        judgeScoreMap.set(model, jCount > 0 ? Math.round((jTotal / jCount) * 10) / 10 : null);
      }
    }

    const rollup: CategoryRollup = {
      category,
      taskCount: taskNames.length,
      scores,
    };
    if (judgeScoreMap) {
      rollup.judgeScores = judgeScoreMap;
    }
    rollups.push(rollup);
  }

  // Sort by category name for consistent output
  rollups.sort((a, b) => a.category.localeCompare(b.category));

  return rollups;
}

/**
 * Build a table listing recent runs with row numbers, dates, models, task counts, and status.
 */
export function buildRunListTable(entries: RunListEntry[]): string {
  const table = new Table({
    head: [
      chalk.bold('#'),
      chalk.bold('Date'),
      chalk.bold('Models'),
      chalk.bold('Tasks'),
      chalk.bold('Status'),
    ],
    style: { head: [] },
  });

  for (const entry of entries) {
    table.push([
      String(entry.rowNumber),
      entry.date,
      entry.models.join(', '),
      String(entry.taskCount),
      entry.status,
    ]);
  }

  return table.toString();
}

/**
 * Build a detailed per-model view of task results with optional response truncation.
 */
export function buildDetailView(
  models: string[],
  taskResults: Map<string, Map<string, {
    score: number | null;
    response: string;
    judgeScore?: number | null;
    judgeReasoning?: string | null;
  }>>,
  verbose: boolean,
): string {
  // Detect whether any result in the entire dataset has judge data (D-09 pattern)
  const hasJudgeData = [...taskResults.values()].some(modelMap =>
    [...modelMap.values()].some(r => r.judgeScore !== null && r.judgeScore !== undefined)
  );

  const lines: string[] = [];

  for (const model of models) {
    lines.push('');
    lines.push(chalk.bold.underline(model));
    lines.push('');

    for (const [taskName, modelResults] of taskResults) {
      const result = modelResults.get(model);
      if (!result) continue;

      lines.push(`  ${chalk.bold(taskName)}: ${formatScore(result.score)}`);
      const response = verbose ? result.response : truncateResponse(result.response);
      lines.push(`  ${chalk.dim('Response:')} ${response}`);

      // Judge score display (D-07, D-08)
      if (result.judgeScore !== null && result.judgeScore !== undefined) {
        const reasoningPart = result.judgeReasoning
          ? ' -- ' + (result.judgeReasoning.length > 120
              ? result.judgeReasoning.slice(0, 120) + '...'
              : result.judgeReasoning)
          : '';
        lines.push(`  ${chalk.dim('Judge:')} ${formatScore(result.judgeScore)}${reasoningPart}`);
      } else if (hasJudgeData) {
        lines.push(`  ${chalk.dim('Judge: --')}`);
      }

      lines.push('');
    }
  }

  return lines.join('\n');
}
