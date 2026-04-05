import { describe, it, expect } from 'vitest';
import { scoreConstraintCheck } from '../methods/constraint-check.js';

describe('scoreConstraintCheck', () => {
  it('all constraints passing returns score 5', () => {
    const result = scoreConstraintCheck('hello world', [
      { type: 'contains_text', value: 'hello' },
      { type: 'word_count_min', value: 2 },
    ]);
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('no constraints passing returns score 0', () => {
    const result = scoreConstraintCheck('hello', [
      { type: 'contains_text', value: 'goodbye' },
      { type: 'word_count_min', value: 10 },
    ]);
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
  });

  it('2 of 3 constraints passing returns score 3', () => {
    // Math.round(2/3 * 5) = Math.round(3.33) = 3
    const result = scoreConstraintCheck('one two three', [
      { type: 'word_count_min', value: 3 },
      { type: 'word_count_max', value: 5 },
      { type: 'contains_text', value: 'four' },
    ]);
    expect(result.score).toBe(3);
    expect(result.pass).toBe(true);
  });

  it('1 of 3 constraints passing returns score 2', () => {
    // Math.round(1/3 * 5) = Math.round(1.67) = 2
    const result = scoreConstraintCheck('hello', [
      { type: 'word_count_min', value: 1 },
      { type: 'word_count_min', value: 10 },
      { type: 'contains_text', value: 'goodbye' },
    ]);
    expect(result.score).toBe(2);
    expect(result.pass).toBe(false);
  });

  it('1 of 2 constraints passing returns score 3', () => {
    // Math.round(1/2 * 5) = Math.round(2.5) = 3
    const result = scoreConstraintCheck('hello', [
      { type: 'word_count_min', value: 1 },
      { type: 'contains_text', value: 'goodbye' },
    ]);
    expect(result.score).toBe(3);
    expect(result.pass).toBe(true);
  });

  it('word_count_min constraint: "one two three" passes min 3', () => {
    const result = scoreConstraintCheck('one two three', [
      { type: 'word_count_min', value: 3 },
    ]);
    expect(result.score).toBe(5);
  });

  it('word_count_max constraint: "one two three" passes max 5', () => {
    const result = scoreConstraintCheck('one two three', [
      { type: 'word_count_max', value: 5 },
    ]);
    expect(result.score).toBe(5);
  });

  it('contains_text constraint: "hello world" passes contains "world"', () => {
    const result = scoreConstraintCheck('hello world', [
      { type: 'contains_text', value: 'world' },
    ]);
    expect(result.score).toBe(5);
  });

  it('format_regex constraint: "123" passes pattern "^\\d+$"', () => {
    const result = scoreConstraintCheck('123', [
      { type: 'format_regex', value: '^\\d+$' },
    ]);
    expect(result.score).toBe(5);
  });

  it('line_count_min constraint: "a\\nb\\nc" passes min 3', () => {
    const result = scoreConstraintCheck('a\nb\nc', [
      { type: 'line_count_min', value: 3 },
    ]);
    expect(result.score).toBe(5);
  });

  it('line_count_max constraint: "a\\nb" passes max 3', () => {
    const result = scoreConstraintCheck('a\nb', [
      { type: 'line_count_max', value: 3 },
    ]);
    expect(result.score).toBe(5);
  });

  it('invalid format_regex does not crash, constraint fails with error info', () => {
    const result = scoreConstraintCheck('test', [
      { type: 'format_regex', value: '[invalid(regex' },
    ]);
    expect(result.score).toBe(0);
    expect(result.details.matchInfo).toMatch(/FAIL/i);
  });

  it('details.method is "constraint_check"', () => {
    const result = scoreConstraintCheck('test', [
      { type: 'contains_text', value: 'test' },
    ]);
    expect(result.method).toBe('constraint_check');
  });

  it('details.matchInfo lists each constraint and pass/fail', () => {
    const result = scoreConstraintCheck('hello world', [
      { type: 'contains_text', value: 'hello' },
      { type: 'contains_text', value: 'goodbye' },
    ]);
    expect(result.details.matchInfo).toMatch(/PASS/i);
    expect(result.details.matchInfo).toMatch(/FAIL/i);
  });
});
