import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';

// Mock all external dependencies
vi.mock('../../config/loader.js', () => ({
  loadConfig: vi.fn(),
}));

const mockComplete = vi.fn();
vi.mock('../../providers/openclaw.js', () => ({
  OpenClawProvider: class MockProvider {
    complete = mockComplete;
    constructor() {}
  },
}));

const mockInsertRun = vi.fn().mockReturnValue({ run: vi.fn() });
const mockInsertResult = vi.fn().mockReturnValue({ run: vi.fn() });
const mockUpdateSet = vi.fn().mockReturnValue({
  where: vi.fn().mockReturnValue({ run: vi.fn() }),
});

vi.mock('../../db/client.js', () => ({
  initDb: vi.fn(),
  getDb: vi.fn(() => ({
    insert: vi.fn((table: any) => ({
      values: table._.name === 'runs' ? mockInsertRun : mockInsertResult,
    })),
    update: vi.fn(() => ({
      set: mockUpdateSet,
    })),
  })),
  resetDb: vi.fn(),
}));

vi.mock('../../db/schema.js', () => ({
  runs: { _: { name: 'runs' }, id: 'id' },
  results: { _: { name: 'results' } },
}));

import { loadConfig } from '../../config/loader.js';
import { registerRunCommand } from '../commands/run.js';

const mockLoadConfig = vi.mocked(loadConfig);

const testConfig = {
  models: [
    { name: 'GPT-4o', id: 'gpt-4o', provider: 'openclaw' },
    { name: 'Qwen', id: 'qwen-2.5', provider: 'openclaw' },
  ],
  openclaw: { base_url: 'https://api.test.com/v1', api_key: 'test-key' },
  defaults: { temperature: 0, max_tokens: 2048 },
};

describe('run command', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerRunCommand(program);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('registers a "run" command on the program', () => {
    const runCmd = program.commands.find(c => c.name() === 'run');
    expect(runCmd).toBeDefined();
    expect(runCmd!.description()).toBe('Run benchmark against configured models');
  });

  it('accepts --models and --config options', () => {
    const runCmd = program.commands.find(c => c.name() === 'run');
    const modelsOption = runCmd!.options.find(o => o.long === '--models');
    const configOption = runCmd!.options.find(o => o.long === '--config');
    expect(modelsOption).toBeDefined();
    expect(configOption).toBeDefined();
  });

  it('--models flag filters to matching models from config', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    // Should only call complete once (for GPT-4o, not Qwen)
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it('creates a run record in DB and inserts result records', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    // Run record created
    expect(mockInsertRun).toHaveBeenCalledTimes(1);
    const runValues = mockInsertRun.mock.calls[0][0];
    expect(runValues.status).toBe('running');
    expect(runValues.id).toBeDefined();

    // Result record created
    expect(mockInsertResult).toHaveBeenCalledTimes(1);
    const resultValues = mockInsertResult.mock.calls[0][0];
    expect(resultValues.model).toBe('gpt-4o');
    expect(resultValues.taskName).toBe('test-prompt');
    expect(resultValues.response).toBe('4');
  });

  it('reports error for unmatched --models value', async () => {
    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('process.exit'); });

    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });

    await expect(
      program.parseAsync(['run', '--models', 'nonexistent'], { from: 'user' })
    ).rejects.toThrow();

    const errOutput = vi.mocked(console.error).mock.calls.map(c => c.join(' ')).join(' ');
    expect(errOutput).toContain('No matching models found');
    expect(errOutput).toContain('GPT-4o');

    mockExit.mockRestore();
  });
});
