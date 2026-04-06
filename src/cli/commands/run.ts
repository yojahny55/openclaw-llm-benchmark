import type { Command } from 'commander';
import { loadConfig } from '../../config/loader.js';
import { OpenClawProvider } from '../../providers/openclaw.js';
import { getDb, initDb } from '../../db/client.js';
import { runs, results } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import chalk from 'chalk';
import { loadTasks } from '../../tasks/loader.js';
import { scoreResponse } from '../../scoring/engine.js';
import type { ScoringResult } from '../../scoring/types.js';
import { filterTasks, getAvailableFilters } from '../../tasks/filter.js';
import { withRetry } from '../../utils/retry.js';
import { buildComparisonTable, buildCategorySummary, computeCategoryRollups } from '../../results/formatter.js';
import { buildRunSnapshot, persistRunAsJson } from '../../results/repository.js';
import OpenAI from 'openai';
import { judgeResponse } from '../../judge/index.js';
import type { JudgeResult } from '../../judge/index.js';
import Table from 'cli-table3';

export function registerRunCommand(program: Command): void {
  program
    .command('run')
    .description('Run benchmark against configured models')
    .option('-m, --models <models...>', 'Models to test (by name from config)')
    .option('-t, --tasks <tasks>', 'Tasks or categories to run (comma-separated)')
    .option('-c, --config <path>', 'Path to config file')
    .option('--judge <model>', 'Model to use as LLM judge for scoring')
    .addHelpText('after', `
Examples:
  $ llm-bench run                          Run all tasks against all configured models
  $ llm-bench run -m gpt-4o -m kimi-k2    Run against specific models only
  $ llm-bench run -t coding,reasoning      Run specific task categories
  $ llm-bench run --judge qwen-plus        Run with LLM judge scoring

See also: llm-bench results, llm-bench judge`)
    .action(async (options: { models?: string[]; tasks?: string; config?: string; judge?: string }) => {
      try {
        const config = await loadConfig(options.config);

        // Resolve which models to run
        let modelsToRun = config.models;
        if (options.models && options.models.length > 0) {
          modelsToRun = config.models.filter(m =>
            options.models!.some(name =>
              m.name.toLowerCase() === name.toLowerCase() ||
              m.id.toLowerCase() === name.toLowerCase()
            )
          );
          if (modelsToRun.length === 0) {
            console.error(chalk.red('Error:'), 'No matching models found. Available:', config.models.map(m => m.name).join(', '));
            process.exit(1);
          }
        }

        // Resolve API key - never log the key value (T-02-01)
        const apiKey = config.openclaw.api_key || process.env.OPENCLAW_API_KEY;
        if (!apiKey) {
          console.error(chalk.red('Error:'), 'No API key configured. Set openclaw.api_key in llm-bench.yaml or export OPENCLAW_API_KEY.');
          process.exit(1);
        }

        // Judge client setup
        let judgeClient: OpenAI | null = null;
        const judgeModel = options.judge ?? null;
        if (judgeModel) {
          judgeClient = new OpenAI({
            baseURL: config.openclaw.base_url,
            apiKey,
            maxRetries: 0,
          });
        }

        // Initialize DB and create run record
        initDb();
        const db = getDb();
        const runId = crypto.randomUUID();
        const startedAt = new Date().toISOString();
        db.insert(runs).values({
          id: runId,
          startedAt,
          config: JSON.stringify(config),
          status: 'running',
          judgeModel: judgeModel,
        }).run();

        // Create provider and load tasks
        const provider = new OpenClawProvider(config.openclaw.base_url, apiKey);
        const tasks = loadTasks();

        // Task filtering
        let filteredTasks = tasks;
        if (options.tasks) {
          const filters = options.tasks.split(',').map(f => f.trim()).filter(Boolean);
          filteredTasks = filterTasks(tasks, filters);
          if (filteredTasks.length === 0) {
            const available = getAvailableFilters(tasks);
            console.error(chalk.red('Error:'), 'No matching tasks found.');
            console.error('Available tasks:', available.names.join(', '));
            console.error('Available categories:', available.categories.join(', '));
            process.exit(1);
          }
        }

        // Summary header
        console.log(chalk.bold('\n=== Benchmark Run ==='));
        console.log(`Models: ${modelsToRun.map(m => m.name).join(', ')}`);
        console.log(`Tasks:  ${filteredTasks.length} tasks across ${new Set(filteredTasks.map(t => t.category)).size} categories`);
        console.log(`Params: temperature=${config.defaults.temperature}, max_tokens=${config.defaults.max_tokens}`);
        if (judgeModel) {
          console.log(`Judge:  ${judgeModel}`);
        }
        console.log();

        // Judge tracking for summary
        const judgeModelScores = new Map<string, number[]>();
        let judgeSuccessCount = 0;
        let judgeFailCount = 0;
        let judgeSkipCount = 0;

        // Model-level tracking
        const modelResults: Array<{ name: string; status: 'completed' | 'skipped'; reason?: string; pass: number; fail: number }> = [];

        for (const model of modelsToRun) {
          console.log(chalk.blue(`Testing ${model.name} (${model.id})...`));
          let passCount = 0;
          let failCount = 0;

          for (const task of filteredTasks) {
            // Progress display
            const modelIdx = modelsToRun.indexOf(model) + 1;
            const taskIdx = filteredTasks.indexOf(task) + 1;
            process.stdout.write(
              chalk.dim(`[model ${modelIdx}/${modelsToRun.length}] [task ${taskIdx}/${filteredTasks.length}] `) +
              `${task.name}...`
            );

            try {
              // Build messages array with optional system prompt
              const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
              if ('system_prompt' in task && task.system_prompt) {
                messages.push({ role: 'system', content: task.system_prompt });
              }
              messages.push({ role: 'user', content: task.prompt });

              // Retry wrapping
              const response = await withRetry(
                () => provider.complete({
                  model: model.id,
                  messages,
                  temperature: config.defaults.temperature,
                  maxTokens: config.defaults.max_tokens,
                }),
                {
                  maxAttempts: 3,
                  baseDelayMs: 1000,
                  onRetry: (attempt, error) => {
                    console.log(chalk.dim(`  Retry ${attempt + 1}/3 for ${task.name} on ${model.name}...`));
                  },
                }
              );

              // Score the response
              const scoringResult: ScoringResult = scoreResponse(task, response.content);

              if (scoringResult.pass) {
                passCount++;
              } else {
                failCount++;
              }

              // Judge scoring (inline, after deterministic scoring)
              let judgeResult: JudgeResult | null = null;
              if (judgeClient && judgeModel) {
                try {
                  judgeResult = await judgeResponse(
                    {
                      taskPrompt: task.prompt,
                      taskCategory: task.category,
                      modelResponse: response.content,
                      rubric: (task as any).judge_rubric,
                    },
                    judgeModel,
                    judgeClient,
                  );
                  if (judgeResult) {
                    judgeSuccessCount++;
                    if (!judgeModelScores.has(model.id)) judgeModelScores.set(model.id, []);
                    judgeModelScores.get(model.id)!.push(judgeResult.score);
                  } else {
                    judgeFailCount++;
                  }
                } catch {
                  judgeResult = null;
                  judgeFailCount++;
                }
              }

              // Save result with scoring metadata
              db.insert(results).values({
                id: crypto.randomUUID(),
                runId,
                model: model.id,
                taskName: task.name,
                prompt: task.prompt,
                response: response.content,
                score: scoringResult.score,
                scoringMethod: scoringResult.method,
                scoringDetails: JSON.stringify(scoringResult.details),
                latencyMs: response.latencyMs,
                promptTokens: response.usage.promptTokens,
                completionTokens: response.usage.completionTokens,
                createdAt: new Date().toISOString(),
                ...(judgeModel ? {
                  judgeScore: judgeResult?.score ?? null,
                  judgeModel: judgeResult ? judgeModel : null,
                  judgeDetails: judgeResult ? JSON.stringify({
                    reasoning: judgeResult.reasoning,
                    rubricUsed: judgeResult.rubricUsed,
                  }) : null,
                } : {}),
              }).run();

              // Display scoring transparency
              const scoreColor = scoringResult.pass ? chalk.green : chalk.red;
              const passLabel = scoringResult.pass ? 'PASS' : 'FAIL';
              let scoreLine = ` ${scoreColor(`${scoringResult.score}/5`)} ${scoreColor(passLabel)} (${scoringResult.method})`;

              // Judge display
              if (judgeModel) {
                if (judgeResult) {
                  scoreLine += chalk.dim(' | ') + `Judge: ${judgeResult.score}/5`;
                } else {
                  scoreLine += chalk.dim(' | ') + chalk.dim.yellow('Judge: FAILED');
                }
              }
              console.log(scoreLine);

              const matchInfo = scoringResult.details.matchInfo.length > 120
                ? scoringResult.details.matchInfo.slice(0, 120) + '...'
                : scoringResult.details.matchInfo;
              console.log(chalk.dim(`    ${matchInfo}`));
            } catch (error) {
              failCount++;
              // Record failed result with score: null
              db.insert(results).values({
                id: crypto.randomUUID(),
                runId,
                model: model.id,
                taskName: task.name,
                prompt: task.prompt,
                response: error instanceof Error ? error.message : String(error),
                score: null,
                scoringMethod: null,
                scoringDetails: null,
                latencyMs: null,
                promptTokens: null,
                completionTokens: null,
                createdAt: new Date().toISOString(),
              }).run();
              console.log(chalk.red(` FAILED (${error instanceof Error ? error.message : 'unknown error'})`));
              if (judgeModel) {
                judgeSkipCount++;
              }
            }
          }

          // Model skip detection
          if (passCount === 0 && failCount === filteredTasks.length) {
            modelResults.push({ name: model.name, status: 'skipped', reason: 'all tasks failed', pass: 0, fail: failCount });
          } else {
            modelResults.push({ name: model.name, status: 'completed', pass: passCount, fail: failCount });
          }

          console.log();
        }

        // Run summary
        console.log(chalk.bold('\n=== Run Summary ==='));
        const completed = modelResults.filter(m => m.status === 'completed');
        const skipped = modelResults.filter(m => m.status === 'skipped');
        const totalPass = modelResults.reduce((s, m) => s + m.pass, 0);
        const totalFail = modelResults.reduce((s, m) => s + m.fail, 0);

        console.log(`Models completed: ${completed.length}/${modelResults.length}`);
        if (skipped.length > 0) {
          for (const m of skipped) {
            console.log(chalk.yellow(`  Skipped: ${m.name} (${m.reason})`));
          }
        }
        console.log(`Total: ${chalk.green(`${totalPass} passed`)} / ${chalk.red(`${totalFail} failed`)}`);

        // Run status logic
        let runStatus: string;
        if (skipped.length === modelResults.length) {
          runStatus = 'failed';
        } else if (skipped.length > 0) {
          runStatus = 'partial';
        } else {
          runStatus = 'completed';
        }

        db.update(runs).set({
          completedAt: new Date().toISOString(),
          status: runStatus,
        }).where(eq(runs.id, runId)).run();

        // Build comparison data from this run's results
        const runResults = db.select().from(results).where(eq(results.runId, runId)).all();
        const modelNames = modelsToRun.map(m => m.id);
        const taskCategoryMap = new Map(filteredTasks.map(t => [t.name, t.category]));

        // Build taskResults: Map<taskName, Map<modelId, score>>
        // Sort by category then task name for consistent display
        const sortedTaskNames = [...new Set(runResults.map(r => r.taskName))].sort((a, b) => {
          const catA = taskCategoryMap.get(a) ?? '';
          const catB = taskCategoryMap.get(b) ?? '';
          return catA.localeCompare(catB) || a.localeCompare(b);
        });

        const taskResultsMap = new Map<string, Map<string, number | null>>();
        for (const taskName of sortedTaskNames) {
          const modelScores = new Map<string, number | null>();
          for (const modelId of modelNames) {
            const result = runResults.find(r => r.taskName === taskName && r.model === modelId);
            modelScores.set(modelId, result?.score ?? null);
          }
          taskResultsMap.set(taskName, modelScores);
        }

        // Build judge results map for dual-column display (D-11)
        const judgeTaskResultsMap = judgeModel
          ? (() => {
              const map = new Map<string, Map<string, number | null>>();
              for (const taskName of sortedTaskNames) {
                const modelScores = new Map<string, number | null>();
                for (const modelId of modelNames) {
                  const result = runResults.find(r => r.taskName === taskName && r.model === modelId);
                  modelScores.set(modelId, result?.judgeScore ?? null);
                }
                map.set(taskName, modelScores);
              }
              return map;
            })()
          : undefined;

        // Comparison table (per D-04: automatically at end of run)
        console.log(chalk.bold('\n=== Comparison Table ==='));
        console.log(buildComparisonTable(modelNames, taskResultsMap, judgeTaskResultsMap));

        // Category summary (per D-17: separate table below comparison)
        const rollups = computeCategoryRollups(modelNames, taskResultsMap, taskCategoryMap, judgeTaskResultsMap);
        console.log(chalk.bold('\n=== Category Summary ==='));
        console.log(buildCategorySummary(rollups, modelNames));

        // JSON persistence (per D-09: at run completion after DB update)
        try {
          const runRow = db.select().from(runs).where(eq(runs.id, runId)).all()[0];
          const snapshot = buildRunSnapshot(runRow, runResults, filteredTasks);
          const jsonPath = persistRunAsJson(snapshot);
          console.log(chalk.dim(`Results saved: ${jsonPath}`));
        } catch (err) {
          console.error(chalk.yellow('Warning:'), 'Failed to save JSON snapshot:', err instanceof Error ? err.message : String(err));
        }

        // Judge summary
        if (judgeModel) {
          console.log(chalk.bold('\n=== Judge Summary ==='));
          console.log(`Judge model: ${judgeModel}`);
          console.log(`Tasks judged: ${judgeSuccessCount} | Failed: ${judgeFailCount} | Skipped: ${judgeSkipCount}`);

          if (judgeModelScores.size > 0) {
            const table = new Table({
              head: ['Model', 'Avg Judge Score', 'Tasks Judged'],
            });
            for (const [modelId, scores] of judgeModelScores) {
              const avg = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
              table.push([modelId, `${avg}/5`, `${scores.length}`]);
            }
            console.log(table.toString());
          }
        }

        console.log(chalk.green('Benchmark complete.'), chalk.dim(`Run ID: ${runId}`));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
