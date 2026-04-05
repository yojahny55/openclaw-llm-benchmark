import { describe, it, expect } from 'vitest';
import { filterTasks, getAvailableFilters } from '../filter.js';
import type { Task } from '../schema.js';

// Inline task fixtures matching the Task type
const fixtures: Task[] = [
  {
    name: 'basic-arithmetic',
    category: 'reasoning',
    prompt: 'What is 2+2?',
    scoring_method: 'exact_match',
    expected_output: '4',
  },
  {
    name: 'logic-puzzle',
    category: 'reasoning',
    prompt: 'If A > B and B > C, is A > C?',
    scoring_method: 'exact_match',
    expected_output: 'yes',
  },
  {
    name: 'fizzbuzz',
    category: 'coding',
    prompt: 'Write fizzbuzz in Python',
    scoring_method: 'contains',
    expected_output: 'for',
  },
  {
    name: 'follow-format',
    category: 'instruction_following',
    prompt: 'Respond with exactly 3 bullet points',
    scoring_method: 'constraint_check',
    constraints: [{ type: 'line_count_min', value: 3 }],
  },
  {
    name: 'capital-city',
    category: 'general_knowledge',
    prompt: 'What is the capital of France?',
    scoring_method: 'exact_match',
    expected_output: 'Paris',
  },
];

describe('filterTasks', () => {
  it('returns only tasks matching a given category name', () => {
    const result = filterTasks(fixtures, ['reasoning']);
    expect(result).toHaveLength(2);
    expect(result.every(t => t.category === 'reasoning')).toBe(true);
  });

  it('matches categories case-insensitively', () => {
    const result = filterTasks(fixtures, ['REASONING']);
    expect(result).toHaveLength(2);
    expect(result.every(t => t.category === 'reasoning')).toBe(true);
  });

  it('matches categories with hyphens (instruction-following -> instruction_following)', () => {
    const result = filterTasks(fixtures, ['instruction-following']);
    expect(result).toHaveLength(1);
    expect(result[0].category).toBe('instruction_following');
  });

  it('matches categories with underscores (instruction_following)', () => {
    const result = filterTasks(fixtures, ['instruction_following']);
    expect(result).toHaveLength(1);
    expect(result[0].category).toBe('instruction_following');
  });

  it('returns only the task matching exact name (case-insensitive)', () => {
    const result = filterTasks(fixtures, ['basic-arithmetic']);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('basic-arithmetic');
  });

  it('returns union of category + name matches', () => {
    const result = filterTasks(fixtures, ['coding', 'basic-arithmetic']);
    expect(result).toHaveLength(2);
    const names = result.map(t => t.name).sort();
    expect(names).toEqual(['basic-arithmetic', 'fizzbuzz']);
  });

  it('returns empty array for nonexistent filter', () => {
    const result = filterTasks(fixtures, ['nonexistent']);
    expect(result).toHaveLength(0);
  });

  it('returns all tasks when filter array is empty', () => {
    const result = filterTasks(fixtures, []);
    expect(result).toHaveLength(fixtures.length);
  });

  it('handles case-insensitive name match (BASIC-ARITHMETIC)', () => {
    const result = filterTasks(fixtures, ['BASIC-ARITHMETIC']);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('basic-arithmetic');
  });
});

describe('getAvailableFilters', () => {
  it('returns sorted task names and categories', () => {
    const result = getAvailableFilters(fixtures);
    expect(result.names).toEqual([
      'basic-arithmetic',
      'capital-city',
      'fizzbuzz',
      'follow-format',
      'logic-puzzle',
    ]);
    expect(result.categories).toEqual([
      'coding',
      'general_knowledge',
      'instruction_following',
      'reasoning',
    ]);
  });

  it('returns empty arrays for empty task list', () => {
    const result = getAvailableFilters([]);
    expect(result.names).toEqual([]);
    expect(result.categories).toEqual([]);
  });
});
