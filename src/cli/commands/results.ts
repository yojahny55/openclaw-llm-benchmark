import type { Command } from 'commander';
import chalk from 'chalk';
import { getDb, initDb } from '../../db/client.js';
import { runs } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import { getRecentRuns, getRunResults, resolveRunIdentifier } from '../../results/repository.js';
import {
  buildRunListTable,
  buildComparisonTable,
  buildCategorySummary,
  buildDetailView,
  computeCategoryRollups,
} from '../../results/formatter.js';
import { loadTasks } from '../../tasks/loader.js';
import type { RunListEntry } from '../../results/types.js';

export function registerResultsCommand(program: Command): void {
  program
    .command('results')
    .description('List and view benchmark results')
    .argument('[run]', 'Run number (1=most recent) or run ID to view details')
    .option('--verbose', 'Show full untruncated model responses')
    .addHelpText('after', `
Examples:
  $ llm-bench results                      List recent benchmark runs
  $ llm-bench results 1                    View most recent run details
  $ llm-bench results 2 --verbose          View second most recent with full responses

See also: llm-bench run, llm-bench judge`)
    .action(async (run?: string, options?: { verbose?: boolean }) => {
      try {
        initDb();
        const db = getDb();

        if (!run) {
          // List mode: show last 10 runs
          const recentRuns = getRecentRuns(db, 10);

          if (recentRuns.length === 0) {
            console.log(chalk.dim('No benchmark runs found.'));
            return;
          }

          const entries: RunListEntry[] = recentRuns.map((row, i) => {
            let models: string[] = ['unknown'];
            try {
              const config = JSON.parse(row.config);
              if (Array.isArray(config.models)) {
                models = config.models.map((m: { name?: string }) => m.name ?? 'unknown');
              }
            } catch {
              // fallback to ['unknown']
            }

            const taskCount = getRunResults(db, row.id).length;

            return {
              rowNumber: i + 1,
              id: row.id,
              date: row.startedAt,
              models,
              taskCount,
              status: row.status,
            };
          });

          console.log(buildRunListTable(entries));
          console.log(chalk.dim('\nUse "llm-bench results <N>" to view details for a run.'));
          return;
        }

        // Detail mode: show specific run
        const resolvedId = resolveRunIdentifier(db, run);
        if (!resolvedId) {
          console.log(chalk.red('Error:') + ' Run not found: ' + run);
          process.exit(1);
        }

        const runRow = db.select().from(runs).where(eq(runs.id, resolvedId)).all()[0];
        if (!runRow) {
          console.log(chalk.red('Error:') + ' Run not found: ' + run);
          process.exit(1);
        }

        const resultRows = getRunResults(db, resolvedId);

        // Parse config for model names
        let modelNames: string[] = [];
        try {
          const config = JSON.parse(runRow.config);
          if (Array.isArray(config.models)) {
            modelNames = config.models.map((m: { id?: string }) => m.id).filter(Boolean);
          }
        } catch {
          // fallback: extract unique model names from results
        }

        if (modelNames.length === 0) {
          modelNames = [...new Set(resultRows.map(r => r.model))];
        }

        // Load tasks for category mapping
        const tasks = loadTasks();
        const taskCategoryMap = new Map<string, string>(tasks.map(t => [t.name, t.category]));

        // Build taskResults: Map<taskName, Map<modelId, score>>
        // Sort by category then task name
        const sortedTaskNames = [...new Set(resultRows.map(r => r.taskName))].sort((a, b) => {
          const catA = taskCategoryMap.get(a) ?? '';
          const catB = taskCategoryMap.get(b) ?? '';
          return catA.localeCompare(catB) || a.localeCompare(b);
        });

        const taskResults = new Map<string, Map<string, number | null>>();
        for (const taskName of sortedTaskNames) {
          const modelScores = new Map<string, number | null>();
          for (const modelId of modelNames) {
            const result = resultRows.find(r => r.taskName === taskName && r.model === modelId);
            modelScores.set(modelId, result?.score ?? null);
          }
          taskResults.set(taskName, modelScores);
        }

        // Detect judge data presence (D-09: single check for entire table)
        const hasJudgeData = resultRows.some(r => r.judgeScore !== null);

        // Build judge results map (parallel to taskResults)
        const judgeTaskResults = hasJudgeData
          ? (() => {
              const map = new Map<string, Map<string, number | null>>();
              for (const taskName of sortedTaskNames) {
                const modelScores = new Map<string, number | null>();
                for (const modelId of modelNames) {
                  const result = resultRows.find(r => r.taskName === taskName && r.model === modelId);
                  modelScores.set(modelId, result?.judgeScore ?? null);
                }
                map.set(taskName, modelScores);
              }
              return map;
            })()
          : undefined;

        // Print run header
        console.log(chalk.bold('\n=== Run Details ==='));
        console.log(`Date: ${runRow.startedAt}`);
        console.log(`Status: ${runRow.status}`);
        console.log(`Models: ${modelNames.join(', ')}`);

        // Comparison table
        console.log(chalk.bold('\n=== Comparison Table ==='));
        console.log(buildComparisonTable(modelNames, taskResults, judgeTaskResults));

        // Category summary
        const rollups = computeCategoryRollups(modelNames, taskResults, taskCategoryMap, judgeTaskResults);
        console.log(chalk.bold('\n=== Category Summary ==='));
        console.log(buildCategorySummary(rollups, modelNames));

        // Detail view with per-model breakdown (including judge fields)
        const detailResults = new Map<string, Map<string, {
          score: number | null;
          response: string;
          judgeScore?: number | null;
          judgeReasoning?: string | null;
        }>>();
        for (const taskName of sortedTaskNames) {
          const modelMap = new Map<string, {
            score: number | null;
            response: string;
            judgeScore?: number | null;
            judgeReasoning?: string | null;
          }>();
          for (const modelId of modelNames) {
            const result = resultRows.find(r => r.taskName === taskName && r.model === modelId);
            if (result) {
              // Parse judgeDetails for reasoning
              let judgeReasoning: string | null = null;
              if (result.judgeDetails) {
                try {
                  const details = JSON.parse(result.judgeDetails);
                  judgeReasoning = details.reasoning ?? null;
                } catch { /* ignore parse errors */ }
              }
              modelMap.set(modelId, {
                score: result.score,
                response: result.response,
                judgeScore: result.judgeScore ?? null,
                judgeReasoning,
              });
            }
          }
          detailResults.set(taskName, modelMap);
        }

        console.log(chalk.bold('\n=== Per-Model Details ==='));
        console.log(buildDetailView(modelNames, detailResults, options?.verbose ?? false));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
