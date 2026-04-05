import { describe, it, expect } from 'vitest';
import { scoreExactMatch } from '../methods/exact-match.js';

describe('scoreExactMatch', () => {
  it('returns score 5 and pass true for matching strings (after normalization)', () => {
    const result = scoreExactMatch('hello', 'hello', false);
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('returns score 0 and pass false for non-matching strings', () => {
    const result = scoreExactMatch('goodbye', 'hello', false);
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
  });

  it('normalizes by trimming whitespace and lowercasing', () => {
    const result = scoreExactMatch('  Hello  ', 'hello', false);
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('strict=true requires exact byte match: "Hello" does NOT match "hello"', () => {
    const result = scoreExactMatch('Hello', 'hello', true);
    expect(result.score).toBe(0);
    expect(result.pass).toBe(false);
  });

  it('strict=true with exact bytes returns score 5', () => {
    const result = scoreExactMatch('Hello', 'Hello', true);
    expect(result.score).toBe(5);
    expect(result.pass).toBe(true);
  });

  it('details.method is "exact_match"', () => {
    const result = scoreExactMatch('test', 'test', false);
    expect(result.method).toBe('exact_match');
  });

  it('details.expected contains the expected string', () => {
    const result = scoreExactMatch('test', 'expected-value', false);
    expect(result.details.expected).toBe('expected-value');
  });

  it('details.actual contains truncated response (max 200 chars)', () => {
    const longResponse = 'x'.repeat(300);
    const result = scoreExactMatch(longResponse, 'test', false);
    expect(result.details.actual.length).toBeLessThanOrEqual(200);
  });
});
