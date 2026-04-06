import type { Command } from 'commander';
import { loadTasks } from '../../tasks/loader.js';
import Table from 'cli-table3';
import chalk from 'chalk';

function formatCategory(cat: string): string {
  return cat.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export function registerTasksCommand(program: Command): void {
  program
    .command('tasks')
    .description('List available benchmark tasks')
    .addHelpText('after', `
Examples:
  $ llm-bench tasks                        List all available benchmark tasks

See also: llm-bench run`)
    .action(async () => {
      try {
        const tasks = loadTasks();
        const byCategory = Map.groupBy(tasks, t => t.category);

        for (const [category, categoryTasks] of byCategory) {
          console.log(chalk.bold(`\n${formatCategory(category)}`));
          const table = new Table({
            head: [chalk.bold('Name'), chalk.bold('Scoring Method')],
          });
          for (const task of categoryTasks!) {
            table.push([task.name, task.scoring_method]);
          }
          console.log(table.toString());
        }

        console.log(chalk.dim(`\n${tasks.length} task(s) across ${byCategory.size} categories`));
      } catch (error) {
        console.error(chalk.red('Error:'), error instanceof Error ? error.message : String(error));
        process.exit(1);
      }
    });
}
