import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';

vi.mock('../../tasks/loader.js', () => ({
  loadTasks: vi.fn(),
}));

import { loadTasks } from '../../tasks/loader.js';
import { registerTasksCommand } from '../commands/tasks.js';

const mockLoadTasks = vi.mocked(loadTasks);

describe('tasks command', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerTasksCommand(program);
  });

  it('registers a "tasks" command on the program', () => {
    const tasksCmd = program.commands.find(c => c.name() === 'tasks');
    expect(tasksCmd).toBeDefined();
    expect(tasksCmd!.description()).toBe('List available benchmark tasks');
  });

  it('calls loadTasks and outputs category headers and task names', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mockLoadTasks.mockReturnValueOnce([
      {
        name: 'basic-arithmetic',
        category: 'reasoning',
        prompt: 'What is 2+2?',
        scoring_method: 'exact_match',
        expected_output: '4',
      },
      {
        name: 'fizzbuzz-function',
        category: 'coding',
        prompt: 'Write fizzbuzz',
        scoring_method: 'regex',
        expected_pattern: 'function\\s+fizzbuzz',
      },
      {
        name: 'haiku-format',
        category: 'instruction_following',
        prompt: 'Write a haiku',
        scoring_method: 'constraint_check',
        constraints: [{ type: 'line_count_min', value: 3 }],
      },
      {
        name: 'capital-of-france',
        category: 'general_knowledge',
        prompt: 'What is the capital of France?',
        scoring_method: 'contains',
        expected_output: 'Paris',
      },
    ] as any);

    await program.parseAsync(['tasks'], { from: 'user' });

    expect(mockLoadTasks).toHaveBeenCalledOnce();

    const output = consoleSpy.mock.calls.map(c => String(c[0])).join('\n');

    // Category headers
    expect(output).toContain('Reasoning');
    expect(output).toContain('Coding');
    expect(output).toContain('Instruction Following');
    expect(output).toContain('General Knowledge');

    // Task names
    expect(output).toContain('basic-arithmetic');
    expect(output).toContain('fizzbuzz-function');
    expect(output).toContain('haiku-format');
    expect(output).toContain('capital-of-france');

    // Scoring methods
    expect(output).toContain('exact_match');
    expect(output).toContain('regex');
    expect(output).toContain('constraint_check');
    expect(output).toContain('contains');

    // Summary line
    expect(output).toContain('4 task(s) across 4 categories');

    consoleSpy.mockRestore();
    consoleErrSpy.mockRestore();
  });

  it('handles loadTasks errors gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('process.exit'); });

    mockLoadTasks.mockImplementationOnce(() => {
      throw new Error('No task files found');
    });

    await expect(program.parseAsync(['tasks'], { from: 'user' })).rejects.toThrow('process.exit');

    const errOutput = consoleErrSpy.mock.calls.map(c => c.map(String).join(' ')).join('\n');
    expect(errOutput).toContain('No task files found');

    consoleSpy.mockRestore();
    consoleErrSpy.mockRestore();
    exitSpy.mockRestore();
  });
});
