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

export function registerRunCommand(program: Command): void {
  program
    .command('run')
    .description('Run benchmark against configured models')
    .option('-m, --models <models...>', 'Models to test (by name from config)')
    .option('-c, --config <path>', 'Path to config file')
    .action(async (options: { models?: string[]; config?: string }) => {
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
        }).run();

        // Create provider and load tasks
        const provider = new OpenClawProvider(config.openclaw.base_url, apiKey);
        const tasks = loadTasks();

        console.log(chalk.bold('Running benchmark...'));
        console.log(chalk.dim(`${tasks.length} tasks across ${new Set(tasks.map(t => t.category)).size} categories`));
        console.log();

        for (const model of modelsToRun) {
          console.log(chalk.blue(`Testing ${model.name} (${model.id})...`));
          let passCount = 0;
          let failCount = 0;

          for (const task of tasks) {
            try {
              // Build messages array with optional system prompt
              const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
              if ('system_prompt' in task && task.system_prompt) {
                messages.push({ role: 'system', content: task.system_prompt });
              }
              messages.push({ role: 'user', content: task.prompt });

              const response = await provider.complete({
                model: model.id,
                messages,
                temperature: config.defaults.temperature,
                maxTokens: config.defaults.max_tokens,
              });

              // Score the response
              const scoringResult: ScoringResult = scoreResponse(task, response.content);

              if (scoringResult.pass) {
                passCount++;
              } else {
                failCount++;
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
              }).run();

              // Display scoring transparency
              const scoreColor = scoringResult.pass ? chalk.green : chalk.red;
              const passLabel = scoringResult.pass ? 'PASS' : 'FAIL';
              console.log(`  ${scoreColor(`[${task.name}]`)} Score: ${scoreColor(`${scoringResult.score}/5`)} ${scoreColor(passLabel)} (${scoringResult.method})`);

              const matchInfo = scoringResult.details.matchInfo.length > 120
                ? scoringResult.details.matchInfo.slice(0, 120) + '...'
                : scoringResult.details.matchInfo;
              console.log(chalk.dim(`    ${matchInfo}`));
            } catch (error) {
              failCount++;
              console.error(chalk.red(`  [${task.name}] Error: ${error instanceof Error ? error.message : String(error)}`));
            }
          }

          console.log();
          console.log(`  ${chalk.bold('Summary:')} ${chalk.green(`${passCount} passed`)} / ${chalk.red(`${failCount} failed`)} out of ${tasks.length} tasks`);
          console.log();
        }

        // Update run status
        db.update(runs).set({
          completedAt: new Date().toISOString(),
          status: 'completed',
        }).where(eq(runs.id, runId)).run();

        console.log(chalk.green('Benchmark complete.'), chalk.dim(`Run ID: ${runId}`));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
