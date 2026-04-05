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

vi.mock('../../tasks/loader.js', () => ({
  loadTasks: vi.fn(),
}));

vi.mock('../../scoring/engine.js', () => ({
  scoreResponse: vi.fn(),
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
import { loadTasks } from '../../tasks/loader.js';
import { scoreResponse } from '../../scoring/engine.js';
import { registerRunCommand } from '../commands/run.js';

const mockLoadConfig = vi.mocked(loadConfig);
const mockLoadTasks = vi.mocked(loadTasks);
const mockScoreResponse = vi.mocked(scoreResponse);

const testConfig = {
  models: [
    { name: 'GPT-4o', id: 'gpt-4o', provider: 'openclaw' },
    { name: 'Qwen', id: 'qwen-2.5', provider: 'openclaw' },
  ],
  openclaw: { base_url: 'https://api.test.com/v1', api_key: 'test-key' },
  defaults: { temperature: 0, max_tokens: 2048 },
};

const testTasks = [
  {
    name: 'basic-arithmetic',
    category: 'reasoning' as const,
    prompt: 'What is 2+2?',
    scoring_method: 'exact_match' as const,
    expected_output: '4',
  },
  {
    name: 'capital-of-france',
    category: 'general_knowledge' as const,
    prompt: 'What is the capital of France?',
    scoring_method: 'contains' as const,
    expected_output: 'Paris',
  },
];

describe('run command', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerRunCommand(program);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    // Default mock returns
    mockLoadTasks.mockReturnValue(testTasks as any);
    mockScoreResponse.mockReturnValue({
      score: 5,
      pass: true,
      method: 'exact_match',
      details: { expected: '4', actual: '4', matchInfo: 'Exact match (normalized)' },
    });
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

    // Should call complete once per task for GPT-4o only (not Qwen)
    expect(mockComplete).toHaveBeenCalledTimes(testTasks.length);
  });

  it('creates a run record in DB and inserts result records with scoring', async () => {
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

    // Result records created (one per task)
    expect(mockInsertResult).toHaveBeenCalledTimes(testTasks.length);
    const firstResult = mockInsertResult.mock.calls[0][0];
    expect(firstResult.model).toBe('gpt-4o');
    expect(firstResult.taskName).toBe('basic-arithmetic');
    expect(firstResult.response).toBe('4');
    expect(firstResult.score).toBe(5);
    expect(firstResult.scoringMethod).toBe('exact_match');
    expect(firstResult.scoringDetails).toBeDefined();

    // scoreResponse called for each task
    expect(mockScoreResponse).toHaveBeenCalledTimes(testTasks.length);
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
