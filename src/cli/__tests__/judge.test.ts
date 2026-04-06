import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Command } from 'commander';

// Use vi.hoisted for variables referenced inside vi.mock factories
const {
  mockJudgeResponse,
  mockResolveRunIdentifier,
  mockGetRunResults,
  mockUpdateSet,
} = vi.hoisted(() => ({
  mockJudgeResponse: vi.fn(),
  mockResolveRunIdentifier: vi.fn(),
  mockGetRunResults: vi.fn(),
  mockUpdateSet: vi.fn().mockReturnValue({
    where: vi.fn().mockReturnValue({ run: vi.fn() }),
  }),
}));

// Mock all external dependencies
vi.mock('../../config/loader.js', () => ({
  loadConfig: vi.fn(),
}));

vi.mock('openai', () => ({
  default: class MockOpenAI {
    constructor() {}
  },
}));

vi.mock('../../judge/index.js', () => ({
  judgeResponse: mockJudgeResponse,
}));

vi.mock('../../tasks/loader.js', () => ({
  loadTasks: vi.fn(),
}));

vi.mock('../../results/repository.js', () => ({
  resolveRunIdentifier: mockResolveRunIdentifier,
  getRunResults: mockGetRunResults,
}));

vi.mock('../../db/client.js', () => ({
  initDb: vi.fn(),
  getDb: vi.fn(() => ({
    update: vi.fn(() => ({
      set: mockUpdateSet,
    })),
  })),
}));

vi.mock('../../db/schema.js', () => ({
  runs: { id: 'id' },
  results: { id: 'id' },
}));

import { loadConfig } from '../../config/loader.js';
import { loadTasks } from '../../tasks/loader.js';
import { registerJudgeCommand } from '../commands/judge.js';

const mockLoadConfig = vi.mocked(loadConfig);
const mockLoadTasks = vi.mocked(loadTasks);

const testConfig = {
  models: [{ name: 'GPT-4o', id: 'gpt-4o', provider: 'openclaw' }],
  openclaw: { base_url: 'https://api.test.com/v1', api_key: 'test-key' },
  defaults: { temperature: 0, max_tokens: 2048 },
};

const testTasks = [
  {
    name: 'basic-arithmetic',
    category: 'reasoning',
    prompt: 'What is 2+2?',
    scoring_method: 'exact_match',
    expected_output: '4',
  },
  {
    name: 'capital-of-france',
    category: 'general_knowledge',
    prompt: 'Capital of France?',
    scoring_method: 'contains',
    expected_output: 'Paris',
  },
];

const testResultRows = [
  {
    id: 'r1',
    runId: 'run-123',
    model: 'gpt-4o',
    taskName: 'basic-arithmetic',
    prompt: 'What is 2+2?',
    response: '4',
    score: 5,
    scoringMethod: 'exact_match',
    scoringDetails: '{}',
    latencyMs: 100,
    promptTokens: 10,
    completionTokens: 1,
    createdAt: '2026-01-01',
    judgeScore: null,
    judgeModel: null,
    judgeDetails: null,
  },
  {
    id: 'r2',
    runId: 'run-123',
    model: 'gpt-4o',
    taskName: 'capital-of-france',
    prompt: 'Capital of France?',
    response: 'Paris',
    score: 5,
    scoringMethod: 'contains',
    scoringDetails: '{}',
    latencyMs: 100,
    promptTokens: 10,
    completionTokens: 1,
    createdAt: '2026-01-01',
    judgeScore: null,
    judgeModel: null,
    judgeDetails: null,
  },
];

// A failed result row (score === null) to test skip behavior
const failedResultRow = {
  id: 'r3',
  runId: 'run-123',
  model: 'gpt-4o',
  taskName: 'failed-task',
  prompt: 'test',
  response: 'API timeout',
  score: null,
  scoringMethod: null,
  scoringDetails: null,
  latencyMs: null,
  promptTokens: null,
  completionTokens: null,
  createdAt: '2026-01-01',
  judgeScore: null,
  judgeModel: null,
  judgeDetails: null,
};

describe('judge command', () => {
  let program: Command;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerJudgeCommand(program);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    // Default mock returns
    mockLoadConfig.mockResolvedValue(testConfig as any);
    mockLoadTasks.mockReturnValue(testTasks as any);
    mockResolveRunIdentifier.mockReturnValue('run-123');
    mockGetRunResults.mockReturnValue(testResultRows);
    mockJudgeResponse.mockResolvedValue({
      score: 4,
      reasoning: 'ok',
      judgeModel: 'gpt-4o',
      rubricUsed: 'category-default',
    });
  });

  it('registers a "judge" command', () => {
    const judgeCmd = program.commands.find((c) => c.name() === 'judge');
    expect(judgeCmd).toBeDefined();
    expect(judgeCmd!.description()).toContain('Re-judge');
  });

  it('requires --judge option', async () => {
    await expect(
      program.parseAsync(['judge', 'run-123'], { from: 'user' }),
    ).rejects.toThrow();
  });

  it('resolves run ID via resolveRunIdentifier', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    expect(mockResolveRunIdentifier).toHaveBeenCalledWith(
      expect.anything(),
      '1',
    );
  });

  it('errors when run not found', async () => {
    const mockExit = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => {
        throw new Error('process.exit');
      });
    mockResolveRunIdentifier.mockReturnValue(null);

    await expect(
      program.parseAsync(['judge', 'nonexistent', '--judge', 'gpt-4o'], {
        from: 'user',
      }),
    ).rejects.toThrow();

    const errOutput = vi
      .mocked(console.error)
      .mock.calls.map((c) => c.join(' '))
      .join(' ');
    expect(errOutput).toContain('not found');

    mockExit.mockRestore();
  });

  it('calls judgeResponse for each result with score != null', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    // Both testResultRows have score != null, so judgeResponse called twice
    expect(mockJudgeResponse).toHaveBeenCalledTimes(2);
    expect(mockJudgeResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        taskPrompt: 'What is 2+2?',
        modelResponse: '4',
      }),
      'gpt-4o',
      expect.anything(),
    );
  });

  it('skips result rows with score === null', async () => {
    mockGetRunResults.mockReturnValue([
      ...testResultRows,
      failedResultRow,
    ]);

    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    // Only 2 rows with non-null score should be judged (not the failed one)
    expect(mockJudgeResponse).toHaveBeenCalledTimes(2);
  });

  it('updates result rows with judge fields via db.update', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    // Should update for each judged result
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        judgeScore: 4,
        judgeModel: 'gpt-4o',
      }),
    );
  });

  it('overwrites existing judge scores', async () => {
    // Result rows already have judge scores
    const rowsWithExistingScores = testResultRows.map((r) => ({
      ...r,
      judgeScore: 3,
      judgeModel: 'old-model',
      judgeDetails: '{"reasoning":"old"}',
    }));
    mockGetRunResults.mockReturnValue(rowsWithExistingScores);

    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    // Still called -- overwrites per D-12
    expect(mockJudgeResponse).toHaveBeenCalledTimes(2);
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        judgeScore: 4,
        judgeModel: 'gpt-4o',
      }),
    );
  });

  it('updates runs table judge_model', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    // One of the mockUpdateSet calls should be for the runs table judge_model
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        judgeModel: 'gpt-4o',
      }),
    );
  });

  it('shows per-task progress', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    const writeOutput = vi
      .mocked(process.stdout.write)
      .mock.calls.map((c) => String(c[0]))
      .join('\n');
    const logOutput = vi
      .mocked(console.log)
      .mock.calls.map((c) => c.join(' '))
      .join('\n');
    const allOutput = writeOutput + '\n' + logOutput;

    expect(allOutput).toContain('basic-arithmetic');
    expect(allOutput).toMatch(/Judge.*[:\s]*\d/);
  });

  it('shows Judge Summary', async () => {
    await program.parseAsync(['judge', '1', '--judge', 'gpt-4o'], {
      from: 'user',
    });

    const logOutput = vi
      .mocked(console.log)
      .mock.calls.map((c) => c.join(' '))
      .join('\n');

    expect(logOutput).toContain('Judge Summary');
    expect(logOutput).toMatch(/judged.*2|2.*judged|Tasks judged.*2/i);
  });
});
