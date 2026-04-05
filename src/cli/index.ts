import { Command } from 'commander';
import { registerRunCommand } from './commands/run.js';
import { registerModelsCommand } from './commands/models.js';

const program = new Command();

program
  .name('llm-bench')
  .description('LLM benchmarking CLI -- compare models via OpenClaw')
  .version('0.1.0');

registerRunCommand(program);
registerModelsCommand(program);

program.parse();
