import { describe, it, expect } from 'vitest';
import { scoreRegex } from '../methods/regex.js';

describe('scoreRegex', () => {
  it('returns score 5 and pass true when response matches pattern', () => {
    const result = scoreRegex('function fizzbuzz(n) { }', 'function\\s+fizzbuzz');
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('returns score 0 and pass false when response does not match pattern', () => {
    const result = scoreRegex('var x = 42;', 'function\\s+fizzbuzz');
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
  });

  it('pattern with capture groups works correctly', () => {
    const result = scoreRegex('Hello World 123', '(\\w+)\\s+(\\w+)\\s+(\\d+)');
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('invalid regex pattern returns score 0 with error in matchInfo (NOT a thrown exception)', () => {
    const result = scoreRegex('test', '[invalid(regex');
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
    expect(result.details.matchInfo).toMatch(/invalid|error/i);
  });

  it('details.method is "regex"', () => {
    const result = scoreRegex('test', 'test');
    expect(result.method).toBe('regex');
  });
});
