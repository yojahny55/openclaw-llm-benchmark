import { describe, it, expect } from 'vitest';
import { scoreResponse } from '../engine.js';
import type { Task } from '../../tasks/schema.js';

describe('scoreResponse', () => {
  it('dispatches exact_match task to exact-match scorer', () => {
    const task: Task = {
      name: 'test',
      category: 'reasoning',
      prompt: 'What is 2+2?',
      scoring_method: 'exact_match',
      expected_output: '4',
      strict: false,
    };
    const result = scoreResponse(task, '4');
    expect(result.score).toBe(5);
    expect(result.method).toBe('exact_match');
  });

  it('dispatches contains task to contains scorer', () => {
    const task: Task = {
      name: 'test',
      category: 'general_knowledge',
      prompt: 'Capital of France?',
      scoring_method: 'contains',
      expected_output: 'Paris',
    };
    const result = scoreResponse(task, 'The capital is Paris.');
    expect(result.score).toBe(5);
    expect(result.method).toBe('contains');
  });

  it('dispatches regex task to regex scorer', () => {
    const task: Task = {
      name: 'test',
      category: 'coding',
      prompt: 'Write fizzbuzz',
      scoring_method: 'regex',
      expected_pattern: 'function\\s+fizzbuzz',
    };
    const result = scoreResponse(task, 'function fizzbuzz(n) {}');
    expect(result.score).toBe(5);
    expect(result.method).toBe('regex');
  });

  it('dispatches constraint_check task to constraint-check scorer', () => {
    const task: Task = {
      name: 'test',
      category: 'instruction_following',
      prompt: 'Write a haiku',
      scoring_method: 'constraint_check',
      constraints: [
        { type: 'line_count_min', value: 3 },
        { type: 'word_count_min', value: 5 },
      ],
    };
    const result = scoreResponse(task, 'line one here\nline two here\nline three here');
    expect(result.score).toBe(5);
    expect(result.method).toBe('constraint_check');
  });

  it('result always has integer score (0-5), boolean pass, string method, and details object', () => {
    const task: Task = {
      name: 'test',
      category: 'reasoning',
      prompt: 'test',
      scoring_method: 'exact_match',
      expected_output: 'test',
      strict: false,
    };
    const result = scoreResponse(task, 'test');
    expect(Number.isInteger(result.score)).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(5);
    expect(typeof result.pass).toBe('boolean');
    expect(typeof result.method).toBe('string');
    expect(result.details).toBeDefined();
    expect(typeof result.details.expected).toBe('string');
    expect(typeof result.details.actual).toBe('string');
    expect(typeof result.details.matchInfo).toBe('string');
  });

  it('pass is true when score >= 3, false otherwise', () => {
    const passTask: Task = {
      name: 'test',
      category: 'reasoning',
      prompt: 'test',
      scoring_method: 'exact_match',
      expected_output: 'yes',
      strict: false,
    };
    const passResult = scoreResponse(passTask, 'yes');
    expect(passResult.score).toBe(5);
    expect(passResult.pass).toBe(true);

    const failResult = scoreResponse(passTask, 'no');
    expect(failResult.score).toBe(0);
    expect(failResult.pass).toBe(false);
  });
});
