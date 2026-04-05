import { describe, it, expect, beforeEach } from 'vitest';
import { Command } from 'commander';
import { registerResultsCommand } from '../commands/results.js';

describe('results command', () => {
  let program: Command;

  beforeEach(() => {
    program = new Command();
    program.exitOverride();
    registerResultsCommand(program);
  });

  it('registers a "results" command on the program', () => {
    const resultsCmd = program.commands.find(c => c.name() === 'results');
    expect(resultsCmd).toBeDefined();
    expect(resultsCmd!.description()).toBe('List and view benchmark results');
  });

  it('has an optional [run] argument', () => {
    const resultsCmd = program.commands.find(c => c.name() === 'results');
    expect(resultsCmd).toBeDefined();
    // Commander stores registered arguments; check that the argument exists
    const args = resultsCmd!.registeredArguments;
    expect(args.length).toBe(1);
    expect(args[0].name()).toBe('run');
    expect(args[0].required).toBe(false);
  });

  it('has a --verbose option', () => {
    const resultsCmd = program.commands.find(c => c.name() === 'results');
    expect(resultsCmd).toBeDefined();
    const verboseOption = resultsCmd!.options.find(o => o.long === '--verbose');
    expect(verboseOption).toBeDefined();
  });
});
