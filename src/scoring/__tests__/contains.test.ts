import { describe, it, expect } from 'vitest';
import { scoreContains } from '../methods/contains.js';

describe('scoreContains', () => {
  it('returns score 5 and pass true when response contains expected substring', () => {
    const result = scoreContains('The answer is Paris, the capital of France.', 'Paris');
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('returns score 0 and pass false when response does not contain substring', () => {
    const result = scoreContains('The answer is London.', 'Paris');
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
  });

  it('normalized comparison: "The answer is PARIS" contains "paris"', () => {
    const result = scoreContains('The answer is PARIS', 'paris');
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('details.method is "contains"', () => {
    const result = scoreContains('test', 'test');
    expect(result.method).toBe('contains');
  });
});
