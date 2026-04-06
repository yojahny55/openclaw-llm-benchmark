import type { Command } from 'commander';
import OpenAI from 'openai';
import { loadConfig } from '../../config/loader.js';
import { initDb, getDb } from '../../db/client.js';
import { results, runs } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import chalk from 'chalk';
import Table from 'cli-table3';
import { resolveRunIdentifier, getRunResults } from '../../results/repository.js';
import { judgeResponse } from '../../judge/index.js';
import type { JudgeResult } from '../../judge/index.js';
import { loadTasks } from '../../tasks/loader.js';

export function registerJudgeCommand(program: Command): void {
  program
    .command('judge <run-id>')
    .description('Re-judge a previous run with an LLM judge model')
    .requiredOption('--judge <model>', 'Model to use as judge')
    .option('-c, --config <path>', 'Path to config file')
    .addHelpText('after', `
Examples:
  $ llm-bench judge 1 --judge kimi-k2      Re-judge most recent run
  $ llm-bench judge 2 --judge qwen-plus    Re-judge second most recent run

See also: llm-bench run --judge, llm-bench results`)
    .action(async (runIdInput: string, options: { judge: string; config?: string }) => {
      try {
        const config = await loadConfig(options.config);
        const apiKey = config.openclaw.api_key || process.env.OPENCLAW_API_KEY;
        if (!apiKey) {
          console.error(chalk.red('Error:'), 'No API key configured. Set openclaw.api_key in llm-bench.yaml or export OPENCLAW_API_KEY.');
          process.exit(1);
        }

        initDb();
        const db = getDb();

        // Resolve run ID (D-09)
        const runId = resolveRunIdentifier(db, runIdInput);
        if (!runId) {
          console.error(chalk.red('Error:'), `Run not found: ${runIdInput}`);
          process.exit(1);
        }

        // Load task definitions for rubric lookup (Pitfall 3 avoidance)
        const tasks = loadTasks();
        const taskMap = new Map(tasks.map(t => [t.name, t]));

        // Get all results for this run
        const resultRows = getRunResults(db, runId);
        if (resultRows.length === 0) {
          console.error(chalk.red('Error:'), 'No results found for this run.');
          process.exit(1);
        }

        // Filter to rows with valid responses (skip failed API calls per Pitfall 4)
        const judgableRows = resultRows.filter(r => r.score !== null);
        const skippedRows = resultRows.length - judgableRows.length;

        const judgeModel = options.judge;
        const judgeClient = new OpenAI({
          baseURL: config.openclaw.base_url,
          apiKey,
          maxRetries: 0,
        });

        console.log(chalk.bold('\n=== Re-judge Run ==='));
        console.log(`Run: ${runId.slice(0, 8)}...`);
        console.log(`Judge model: ${judgeModel}`);
        console.log(`Tasks to judge: ${judgableRows.length} (${skippedRows} skipped -- no response)`);
        console.log();

        // Judge tracking (D-16)
        const modelScores = new Map<string, number[]>();
        let successCount = 0;
        let failCount = 0;

        for (let i = 0; i < judgableRows.length; i++) {
          const row = judgableRows[i];
          const task = taskMap.get(row.taskName);

          process.stdout.write(
            chalk.dim(`[task ${i + 1}/${judgableRows.length}] `) +
            `${row.taskName}...`
          );

          let judgeResult: JudgeResult | null = null;
          try {
            judgeResult = await judgeResponse(
              {
                taskPrompt: row.prompt,
                taskCategory: task?.category ?? 'general_knowledge',
                modelResponse: row.response,
                rubric: task?.judge_rubric,
              },
              judgeModel,
              judgeClient,
            );
          } catch {
            judgeResult = null;
          }

          // Update result row (D-12: overwrite existing scores)
          db.update(results).set({
            judgeScore: judgeResult?.score ?? null,
            judgeModel: judgeModel,
            judgeDetails: judgeResult ? JSON.stringify({
              reasoning: judgeResult.reasoning,
              rubricUsed: judgeResult.rubricUsed,
            }) : null,
          }).where(eq(results.id, row.id)).run();

          // Display (D-15)
          if (judgeResult) {
            successCount++;
            if (!modelScores.has(row.model)) modelScores.set(row.model, []);
            modelScores.get(row.model)!.push(judgeResult.score);
            console.log(` Judge: ${judgeResult.score}/5`);
          } else {
            failCount++;
            console.log(chalk.dim.yellow(' Judge: FAILED'));
          }
        }

        // Update runs table judge_model (D-07 for re-judge)
        db.update(runs).set({
          judgeModel: judgeModel,
        }).where(eq(runs.id, runId)).run();

        // Judge summary (D-16)
        console.log(chalk.bold('\n=== Judge Summary ==='));
        console.log(`Judge model: ${judgeModel}`);
        console.log(`Tasks judged: ${successCount} | Failed: ${failCount} | Skipped: ${skippedRows}`);

        if (modelScores.size > 0) {
          const table = new Table({
            head: ['Model', 'Avg Judge Score', 'Tasks Judged'],
          });
          for (const [modelId, scores] of modelScores) {
            const avg = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
            table.push([modelId, `${avg}/5`, `${scores.length}`]);
          }
          console.log(table.toString());
        }

        console.log(chalk.green('\nRe-judge complete.'));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
