import { describe, it, expect } from 'vitest';
import chalk from 'chalk';
import {
  formatScore,
  truncateResponse,
  buildComparisonTable,
  buildCategorySummary,
  computeCategoryRollups,
  buildRunListTable,
  buildDetailView,
} from '../formatter.js';
import type { RunListEntry, CategoryRollup } from '../types.js';

describe('formatScore', () => {
  it('returns green "5/5" for score 5', () => {
    expect(formatScore(5)).toBe(chalk.green('5/5'));
  });

  it('returns yellow "4/5" for score 4', () => {
    expect(formatScore(4)).toBe(chalk.yellow('4/5'));
  });

  it('returns yellow "3/5" for score 3', () => {
    expect(formatScore(3)).toBe(chalk.yellow('3/5'));
  });

  it('returns red "2/5" for score 2', () => {
    expect(formatScore(2)).toBe(chalk.red('2/5'));
  });

  it('returns red "0/5" for score 0', () => {
    expect(formatScore(0)).toBe(chalk.red('0/5'));
  });

  it('returns gray "--" for null', () => {
    expect(formatScore(null)).toBe(chalk.gray('--'));
  });

  it('formats decimal scores as "X.X/5"', () => {
    expect(formatScore(3.5)).toBe(chalk.yellow('3.5/5'));
  });

  it('returns red for score 1', () => {
    expect(formatScore(1)).toBe(chalk.red('1/5'));
  });
});

describe('truncateResponse', () => {
  it('returns short string unchanged', () => {
    expect(truncateResponse('short')).toBe('short');
  });

  it('truncates string over 200 chars with "..."', () => {
    const long = 'a'.repeat(201);
    expect(truncateResponse(long)).toBe('a'.repeat(200) + '...');
  });

  it('returns exactly 200 char string unchanged', () => {
    const exact = 'b'.repeat(200);
    expect(truncateResponse(exact)).toBe(exact);
  });
});

describe('buildComparisonTable', () => {
  it('renders model names in header and task names as rows', () => {
    const taskResults = new Map<string, Map<string, number | null>>();
    const modelScores1 = new Map<string, number | null>([['GPT-4', 5], ['Qwen', 3]]);
    const modelScores2 = new Map<string, number | null>([['GPT-4', 4], ['Qwen', 2]]);
    taskResults.set('math_basics', modelScores1);
    taskResults.set('code_review', modelScores2);

    const result = buildComparisonTable(['GPT-4', 'Qwen'], taskResults);
    expect(result).toContain('GPT-4');
    expect(result).toContain('Qwen');
    expect(result).toContain('math_basics');
    expect(result).toContain('code_review');
  });

  it('includes "Overall" row with mean scores', () => {
    const taskResults = new Map<string, Map<string, number | null>>();
    taskResults.set('t1', new Map([['M1', 4], ['M2', 2]]));
    taskResults.set('t2', new Map([['M1', 2], ['M2', 4]]));

    const result = buildComparisonTable(['M1', 'M2'], taskResults);
    expect(result).toContain('Overall');
  });

  it('renders "--" for null scores', () => {
    const taskResults = new Map<string, Map<string, number | null>>();
    taskResults.set('t1', new Map([['M1', null]]));

    const result = buildComparisonTable(['M1'], taskResults);
    expect(result).toContain('--');
  });
});

describe('computeCategoryRollups', () => {
  it('groups tasks by category with mean of non-null scores', () => {
    const taskResults = new Map<string, Map<string, number | null>>();
    taskResults.set('t1', new Map([['M1', 4]]));
    taskResults.set('t2', new Map([['M1', 2]]));
    const taskCategoryMap = new Map([['t1', 'reasoning'], ['t2', 'reasoning']]);

    const rollups = computeCategoryRollups(['M1'], taskResults, taskCategoryMap);
    expect(rollups).toHaveLength(1);
    expect(rollups[0].category).toBe('reasoning');
    expect(rollups[0].taskCount).toBe(2);
    expect(rollups[0].scores.get('M1')).toBe(3); // mean of 4 and 2
  });

  it('returns null for model with all-null scores in a category', () => {
    const taskResults = new Map<string, Map<string, number | null>>();
    taskResults.set('t1', new Map([['M1', null]]));
    taskResults.set('t2', new Map([['M1', null]]));
    const taskCategoryMap = new Map([['t1', 'coding'], ['t2', 'coding']]);

    const rollups = computeCategoryRollups(['M1'], taskResults, taskCategoryMap);
    expect(rollups[0].scores.get('M1')).toBeNull();
  });
});

describe('buildCategorySummary', () => {
  it('renders category names with task count', () => {
    const rollups: CategoryRollup[] = [
      { category: 'Reasoning', taskCount: 2, scores: new Map([['M1', 4]]) },
      { category: 'Coding', taskCount: 3, scores: new Map([['M1', 3]]) },
    ];
    const result = buildCategorySummary(rollups, ['M1']);
    expect(result).toContain('Reasoning (2 tasks)');
    expect(result).toContain('Coding (3 tasks)');
  });

  it('shows "--" not NaN for all-null category', () => {
    const rollups: CategoryRollup[] = [
      { category: 'Reasoning', taskCount: 1, scores: new Map([['M1', null]]) },
    ];
    const result = buildCategorySummary(rollups, ['M1']);
    expect(result).toContain('--');
    expect(result).not.toContain('NaN');
  });

  it('includes "Overall" row', () => {
    const rollups: CategoryRollup[] = [
      { category: 'Reasoning', taskCount: 2, scores: new Map([['M1', 4]]) },
    ];
    const result = buildCategorySummary(rollups, ['M1']);
    expect(result).toContain('Overall');
  });
});

describe('buildComparisonTable dual-column mode', () => {
  const taskResults = new Map<string, Map<string, number | null>>([
    ['t1', new Map([['M1', 5], ['M2', 3]])],
    ['t2', new Map([['M1', 4], ['M2', 2]])],
  ]);
  const judgeResults = new Map<string, Map<string, number | null>>([
    ['t1', new Map([['M1', 4], ['M2', 4]])],
    ['t2', new Map([['M1', 3], ['M2', 1]])],
  ]);

  it('renders "Det" and "Judge" in headers when judgeResults provided', () => {
    const result = buildComparisonTable(['M1', 'M2'], taskResults, judgeResults);
    expect(result).toContain('Det');
    expect(result).toContain('Judge');
  });

  it('renders identically to v1.0 when judgeResults is undefined (no Det/Judge)', () => {
    const result = buildComparisonTable(['M1', 'M2'], taskResults, undefined);
    expect(result).not.toContain('Det');
    expect(result).not.toContain('Judge');
  });

  it('Overall row contains two formatted scores per model when judgeResults provided', () => {
    const result = buildComparisonTable(['M1', 'M2'], taskResults, judgeResults);
    expect(result).toContain('Overall');
    // Should have both det and judge scores rendered
    // M1 det mean = (5+4)/2 = 4.5, M1 judge mean = (4+3)/2 = 3.5
    expect(result).toContain('4.5/5');
    expect(result).toContain('3.5/5');
  });

  it('handles null judge scores with "--"', () => {
    const judgeWithNull = new Map<string, Map<string, number | null>>([
      ['t1', new Map([['M1', null]])],
    ]);
    const singleTaskResults = new Map<string, Map<string, number | null>>([
      ['t1', new Map([['M1', 5]])],
    ]);
    const result = buildComparisonTable(['M1'], singleTaskResults, judgeWithNull);
    expect(result).toContain('--');
    expect(result).toContain('Det');
  });
});

describe('computeCategoryRollups with judge data', () => {
  it('populates judgeScores on returned CategoryRollup when judgeResults provided', () => {
    const taskResults = new Map<string, Map<string, number | null>>([
      ['t1', new Map([['M1', 4]])],
      ['t2', new Map([['M1', 2]])],
    ]);
    const judgeResults = new Map<string, Map<string, number | null>>([
      ['t1', new Map([['M1', 5]])],
      ['t2', new Map([['M1', 3]])],
    ]);
    const taskCategoryMap = new Map([['t1', 'reasoning'], ['t2', 'reasoning']]);

    const rollups = computeCategoryRollups(['M1'], taskResults, taskCategoryMap, judgeResults);
    expect(rollups[0].judgeScores).toBeDefined();
    expect(rollups[0].judgeScores!.get('M1')).toBe(4); // mean of 5 and 3
  });

  it('returns CategoryRollup with judgeScores undefined when no judgeResults', () => {
    const taskResults = new Map<string, Map<string, number | null>>([
      ['t1', new Map([['M1', 4]])],
    ]);
    const taskCategoryMap = new Map([['t1', 'reasoning']]);

    const rollups = computeCategoryRollups(['M1'], taskResults, taskCategoryMap);
    expect(rollups[0].judgeScores).toBeUndefined();
  });
});

describe('buildCategorySummary dual-column mode', () => {
  it('renders dual columns when rollups have judgeScores', () => {
    const rollups: CategoryRollup[] = [
      {
        category: 'Reasoning',
        taskCount: 2,
        scores: new Map([['M1', 4], ['M2', 3]]),
        judgeScores: new Map([['M1', 5], ['M2', 2]]),
      },
    ];
    const result = buildCategorySummary(rollups, ['M1', 'M2']);
    expect(result).toContain('Det');
    expect(result).toContain('Judge');
  });

  it('renders single-column v1.0 when rollups have no judgeScores', () => {
    const rollups: CategoryRollup[] = [
      {
        category: 'Reasoning',
        taskCount: 2,
        scores: new Map([['M1', 4]]),
      },
    ];
    const result = buildCategorySummary(rollups, ['M1']);
    expect(result).not.toContain('Det');
    expect(result).not.toContain('Judge');
  });
});

describe('buildRunListTable', () => {
  it('renders row numbers, date, models, task count, status', () => {
    const entries: RunListEntry[] = [
      { rowNumber: 1, id: 'abc', date: '2026-04-05', models: ['GPT-4', 'Qwen'], taskCount: 10, status: 'completed' },
    ];
    const result = buildRunListTable(entries);
    expect(result).toContain('1');
    expect(result).toContain('2026-04-05');
    expect(result).toContain('GPT-4, Qwen');
    expect(result).toContain('10');
    expect(result).toContain('completed');
  });
});

describe('buildDetailView with judge data', () => {
  it('shows "Judge:" line with score when judgeScore is present', () => {
    const taskResults = new Map<string, Map<string, { score: number | null; response: string; judgeScore?: number | null; judgeReasoning?: string | null }>>();
    taskResults.set('task1', new Map([['M1', { score: 4, response: 'answer', judgeScore: 4, judgeReasoning: 'Good answer with solid reasoning' }]]));

    const result = buildDetailView(['M1'], taskResults, false);
    expect(result).toContain('Judge:');
    expect(result).toContain('4/5');
    expect(result).toContain('Good answer with solid reasoning');
  });

  it('shows "Judge:" with score but no reasoning when judgeReasoning is null', () => {
    const taskResults = new Map<string, Map<string, { score: number | null; response: string; judgeScore?: number | null; judgeReasoning?: string | null }>>();
    taskResults.set('task1', new Map([['M1', { score: 4, response: 'answer', judgeScore: 3, judgeReasoning: null }]]));

    const result = buildDetailView(['M1'], taskResults, false);
    expect(result).toContain('Judge:');
    expect(result).toContain('3/5');
  });

  it('shows dim "Judge: --" when judgeScore is null but run has judge data', () => {
    const taskResults = new Map<string, Map<string, { score: number | null; response: string; judgeScore?: number | null; judgeReasoning?: string | null }>>();
    taskResults.set('task1', new Map([
      ['M1', { score: 4, response: 'answer', judgeScore: 4, judgeReasoning: 'Good' }],
      ['M2', { score: 3, response: 'answer2', judgeScore: null, judgeReasoning: null }],
    ]));

    const result = buildDetailView(['M1', 'M2'], taskResults, false);
    expect(result).toContain('--');
  });

  it('does not show "Judge:" line when no judge fields exist', () => {
    const taskResults = new Map<string, Map<string, { score: number | null; response: string }>>();
    taskResults.set('task1', new Map([['M1', { score: 4, response: 'answer' }]]));

    const result = buildDetailView(['M1'], taskResults, false);
    expect(result).not.toContain('Judge:');
  });

  it('truncates judgeReasoning longer than 120 chars', () => {
    const longReasoning = 'A'.repeat(200);
    const taskResults = new Map<string, Map<string, { score: number | null; response: string; judgeScore?: number | null; judgeReasoning?: string | null }>>();
    taskResults.set('task1', new Map([['M1', { score: 4, response: 'answer', judgeScore: 5, judgeReasoning: longReasoning }]]));

    const result = buildDetailView(['M1'], taskResults, false);
    expect(result).toContain('A'.repeat(120));
    expect(result).not.toContain('A'.repeat(121));
  });
});

describe('buildDetailView', () => {
  it('truncates responses to 200 chars when verbose=false', () => {
    const longResp = 'x'.repeat(250);
    const taskResults = new Map<string, Map<string, { score: number | null; response: string }>>();
    taskResults.set('task1', new Map([['M1', { score: 4, response: longResp }]]));

    const result = buildDetailView(['M1'], taskResults, false);
    expect(result).toContain('x'.repeat(200) + '...');
    expect(result).not.toContain('x'.repeat(250));
  });

  it('shows full responses when verbose=true', () => {
    const longResp = 'y'.repeat(250);
    const taskResults = new Map<string, Map<string, { score: number | null; response: string }>>();
    taskResults.set('task1', new Map([['M1', { score: 3, response: longResp }]]));

    const result = buildDetailView(['M1'], taskResults, true);
    expect(result).toContain('y'.repeat(250));
  });
});
