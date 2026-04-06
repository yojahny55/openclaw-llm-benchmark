import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';

// Mock all external dependencies
const { mockJudgeResponse } = vi.hoisted(() => ({
  mockJudgeResponse: vi.fn(),
}));
vi.mock('../../judge/index.js', () => ({
  judgeResponse: mockJudgeResponse,
}));

vi.mock('openai', () => ({
  default: class MockOpenAI { constructor() {} },
}));

vi.mock('cli-table3', () => ({
  default: class MockTable {
    rows: any[] = [];
    push(...args: any[]) { this.rows.push(...args); }
    toString() { return '[table]'; }
  },
}));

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

vi.mock('../../tasks/filter.js', () => ({
  filterTasks: vi.fn((tasks: any[], _filters: string[]) => tasks),
  getAvailableFilters: vi.fn(() => ({ names: ['basic-arithmetic', 'capital-of-france'], categories: ['reasoning', 'general_knowledge'] })),
}));

vi.mock('../../utils/retry.js', () => ({
  withRetry: vi.fn((fn: () => Promise<any>) => fn()),
}));

vi.mock('../../results/formatter.js', () => ({
  buildComparisonTable: vi.fn(() => '[comparison table]'),
  buildCategorySummary: vi.fn(() => '[category summary]'),
  computeCategoryRollups: vi.fn(() => []),
}));

vi.mock('../../results/repository.js', () => ({
  buildRunSnapshot: vi.fn(() => ({
    id: 'test-id',
    timestamp: '2026-01-01T00:00:00Z',
    status: 'completed',
    config: { models: [], parameters: {}, openclawBaseUrl: '' },
    tasks: [],
    results: [],
    summary: { perModel: {}, perCategory: {} },
  })),
  persistRunAsJson: vi.fn(() => '/tmp/test.json'),
}));

const mockInsertRun = vi.fn().mockReturnValue({ run: vi.fn() });
const mockInsertResult = vi.fn().mockReturnValue({ run: vi.fn() });
const mockUpdateSet = vi.fn().mockReturnValue({
  where: vi.fn().mockReturnValue({ run: vi.fn() }),
});

const mockSelectAll = vi.fn().mockReturnValue([]);
const mockSelectWhere = vi.fn().mockReturnValue({ all: mockSelectAll });
const mockSelectFrom = vi.fn().mockReturnValue({ where: mockSelectWhere, all: mockSelectAll });

vi.mock('../../db/client.js', () => ({
  initDb: vi.fn(),
  getDb: vi.fn(() => ({
    insert: vi.fn((table: any) => ({
      values: table._.name === 'runs' ? mockInsertRun : mockInsertResult,
    })),
    update: vi.fn(() => ({
      set: mockUpdateSet,
    })),
    select: vi.fn(() => ({
      from: mockSelectFrom,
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
import { filterTasks, getAvailableFilters } from '../../tasks/filter.js';
import { withRetry } from '../../utils/retry.js';

const mockLoadConfig = vi.mocked(loadConfig);
const mockLoadTasks = vi.mocked(loadTasks);
const mockScoreResponse = vi.mocked(scoreResponse);
const mockFilterTasks = vi.mocked(filterTasks);
const mockGetAvailableFilters = vi.mocked(getAvailableFilters);
const mockWithRetry = vi.mocked(withRetry);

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
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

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

  it('--tasks flag filters tasks by calling filterTasks', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockFilterTasks.mockReturnValueOnce([testTasks[0]] as any);
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--tasks', 'reasoning'], { from: 'user' });

    expect(mockFilterTasks).toHaveBeenCalledWith(testTasks, ['reasoning']);
    // Only 1 filtered task x 1 model = 1 call
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it('--tasks with invalid value shows error with available options', async () => {
    const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('process.exit'); });
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockFilterTasks.mockReturnValueOnce([]);

    await expect(
      program.parseAsync(['run', '--models', 'GPT-4o', '--tasks', 'nonexistent'], { from: 'user' })
    ).rejects.toThrow();

    const errOutput = vi.mocked(console.error).mock.calls.map(c => c.join(' ')).join(' ');
    expect(errOutput).toContain('No matching tasks found');
    expect(errOutput).toContain('basic-arithmetic');
    expect(errOutput).toContain('reasoning');

    mockExit.mockRestore();
  });

  it('summary header shows models, tasks, and parameters', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    const logOutput = vi.mocked(console.log).mock.calls.map(c => c.join(' ')).join('\n');
    expect(logOutput).toContain('=== Benchmark Run ===');
    expect(logOutput).toContain('temperature=');
    expect(logOutput).toContain('max_tokens=');
  });

  it('progress output shows model and task counts', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    const writeOutput = vi.mocked(process.stdout.write).mock.calls.map(c => String(c[0])).join('\n');
    expect(writeOutput).toContain('[model 1/');
    expect(writeOutput).toContain('[task 1/');
    expect(writeOutput).toContain('[task 2/');
  });

  it('failed task records result with score null', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    // First call fails, second succeeds
    mockWithRetry
      .mockRejectedValueOnce(new Error('timeout'))
      .mockImplementation((fn: any) => fn());
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    // First task failed, second succeeded = 2 result inserts
    expect(mockInsertResult).toHaveBeenCalledTimes(2);
    const failedResult = mockInsertResult.mock.calls[0][0];
    expect(failedResult.score).toBeNull();
    expect(failedResult.response).toContain('timeout');
  });

  it('run status is partial when model skipped', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    let callCount = 0;
    mockWithRetry.mockImplementation((fn: any) => {
      callCount++;
      // First 2 calls (model 1, all tasks) fail; rest succeed
      if (callCount <= testTasks.length) {
        return Promise.reject(new Error('connection error'));
      }
      return fn();
    });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'qwen-2.5',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run'], { from: 'user' });

    // Check status was set to 'partial'
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'partial' })
    );
  });

  it('run status is failed when all models fail', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockWithRetry.mockRejectedValue(new Error('all broken'));

    await program.parseAsync(['run'], { from: 'user' });

    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed' })
    );
  });

  it('run summary lists completed and skipped models', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    let callCount = 0;
    mockWithRetry.mockImplementation((fn: any) => {
      callCount++;
      // First model (2 tasks) fails; second model succeeds
      if (callCount <= testTasks.length) {
        return Promise.reject(new Error('connection error'));
      }
      return fn();
    });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'qwen-2.5',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run'], { from: 'user' });

    const logOutput = vi.mocked(console.log).mock.calls.map(c => c.join(' ')).join('\n');
    expect(logOutput).toContain('=== Run Summary ===');
    expect(logOutput).toContain('Skipped:');
    expect(logOutput).toContain('GPT-4o');
  });

  // === Judge integration tests ===

  it('accepts --judge option', () => {
    const runCmd = program.commands.find(c => c.name() === 'run');
    const judgeOption = runCmd!.options.find(o => o.long === '--judge');
    expect(judgeOption).toBeDefined();
  });

  it('calls judgeResponse for each task when --judge is provided', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse.mockResolvedValue({
      score: 4,
      reasoning: 'good',
      judgeModel: 'gpt-4o',
      rubricUsed: 'category-default',
    });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    expect(mockJudgeResponse).toHaveBeenCalledTimes(testTasks.length);
    const firstCallArgs = mockJudgeResponse.mock.calls[0];
    expect(firstCallArgs[0]).toEqual(expect.objectContaining({
      taskPrompt: testTasks[0].prompt,
      taskCategory: testTasks[0].category,
      modelResponse: '4',
    }));
    expect(firstCallArgs[1]).toBe('gpt-4o');
  });

  it('persists judge scores to result insert', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse.mockResolvedValue({
      score: 4,
      reasoning: 'good',
      judgeModel: 'gpt-4o',
      rubricUsed: 'category-default',
    });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    const firstResult = mockInsertResult.mock.calls[0][0];
    expect(firstResult.judgeScore).toBe(4);
    expect(firstResult.judgeModel).toBe('gpt-4o');
    expect(firstResult.judgeDetails).toContain('"reasoning"');
    expect(firstResult.judgeDetails).toContain('good');
  });

  it('stores judgeModel on runs table when --judge provided', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse.mockResolvedValue({
      score: 4,
      reasoning: 'good',
      judgeModel: 'gpt-4o',
      rubricUsed: 'category-default',
    });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    const runValues = mockInsertRun.mock.calls[0][0];
    expect(runValues.judgeModel).toBe('gpt-4o');
  });

  it('judge failure stores null and does not abort', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        score: 3,
        reasoning: 'ok',
        judgeModel: 'gpt-4o',
        rubricUsed: 'category-default',
      });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    // Both tasks completed
    expect(mockInsertResult).toHaveBeenCalledTimes(testTasks.length);
    // First result has null judge score
    expect(mockInsertResult.mock.calls[0][0].judgeScore).toBeNull();
    // Second result has judge score 3
    expect(mockInsertResult.mock.calls[1][0].judgeScore).toBe(3);
  });

  it('does not call judgeResponse when --judge is omitted', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });

    await program.parseAsync(['run', '--models', 'GPT-4o'], { from: 'user' });

    expect(mockJudgeResponse).not.toHaveBeenCalled();
    // Result inserts should not have judgeScore set
    const firstResult = mockInsertResult.mock.calls[0][0];
    expect(firstResult.judgeScore).toBeUndefined();
  });

  it('shows Judge: N/5 in output when judge succeeds', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse.mockResolvedValue({
      score: 4,
      reasoning: 'good',
      judgeModel: 'gpt-4o',
      rubricUsed: 'category-default',
    });

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    const logOutput = vi.mocked(console.log).mock.calls.map(c => c.join(' ')).join('\n');
    expect(logOutput).toContain('Judge: 4/5');
  });

  it('shows Judge: FAILED when judge returns null', async () => {
    mockLoadConfig.mockResolvedValueOnce({ ...testConfig });
    mockComplete.mockResolvedValue({
      content: '4',
      model: 'gpt-4o',
      usage: { promptTokens: 10, completionTokens: 1 },
      latencyMs: 100,
    });
    mockJudgeResponse.mockResolvedValue(null);

    await program.parseAsync(['run', '--models', 'GPT-4o', '--judge', 'gpt-4o'], { from: 'user' });

    const logOutput = vi.mocked(console.log).mock.calls.map(c => c.join(' ')).join('\n');
    expect(logOutput).toContain('Judge: FAILED');
  });
});
