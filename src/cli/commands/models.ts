import type { Command } from 'commander';
import { loadConfig } from '../../config/loader.js';
import Table from 'cli-table3';
import chalk from 'chalk';

export function registerModelsCommand(program: Command): void {
  program
    .command('models')
    .description('List configured models')
    .option('-c, --config <path>', 'Path to config file')
    .addHelpText('after', `
Examples:
  $ llm-bench models                       List all configured models
  $ llm-bench models -c ./my-config.yaml   Use a specific config file

See also: llm-bench run, llm-bench tasks`)
    .action(async (options: { config?: string }) => {
      try {
        const config = await loadConfig(options.config);
        const table = new Table({
          head: [
            chalk.bold('Name'),
            chalk.bold('Model ID'),
            chalk.bold('Provider'),
          ],
        });
        for (const model of config.models) {
          table.push([model.name, model.id, model.provider]);
        }
        console.log(table.toString());
        console.log(chalk.dim(`\n${config.models.length} model(s) configured`));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
