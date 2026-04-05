import type { Command } from 'commander';
import { loadConfig } from '../../config/loader.js';
import { OpenClawProvider } from '../../providers/openclaw.js';
import { getDb, initDb } from '../../db/client.js';
import { runs, results } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import chalk from 'chalk';

const TEST_PROMPT = 'What is 2 + 2? Reply with just the number.';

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

        // Create provider
        const provider = new OpenClawProvider(config.openclaw.base_url, apiKey);

        console.log(chalk.bold('Running benchmark...'));
        console.log(chalk.dim(`Test prompt: "${TEST_PROMPT}"`));
        console.log();

        for (const model of modelsToRun) {
          console.log(chalk.blue(`Testing ${model.name} (${model.id})...`));
          try {
            const response = await provider.complete({
              model: model.id,
              messages: [{ role: 'user', content: TEST_PROMPT }],
              temperature: config.defaults.temperature,
              maxTokens: config.defaults.max_tokens,
            });

            // Save result immediately (per D-19 incremental persistence)
            db.insert(results).values({
              id: crypto.randomUUID(),
              runId,
              model: model.id,
              taskName: 'test-prompt',
              prompt: TEST_PROMPT,
              response: response.content,
              score: null,
              latencyMs: response.latencyMs,
              promptTokens: response.usage.promptTokens,
              completionTokens: response.usage.completionTokens,
              createdAt: new Date().toISOString(),
            }).run();

            console.log(chalk.green(`  Response: ${response.content}`));
            console.log(chalk.dim(`  Latency: ${response.latencyMs}ms | Tokens: ${response.usage.promptTokens}+${response.usage.completionTokens}`));
          } catch (error) {
            console.error(chalk.red(`  Error: ${error instanceof Error ? error.message : String(error)}`));
          }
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
