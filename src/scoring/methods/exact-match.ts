import type { ScoringResult } from '../types.js';
import { normalize } from '../normalize.js';

export function scoreExactMatch(response: string, expected: string, strict: boolean): ScoringResult {
  const actual = strict ? response : normalize(response);
  const target = strict ? expected : normalize(expected);

  const isMatch = actual === target;
  const score = isMatch ? 5 : 0;

  return {
    score,
    pass: score >= 3,
    method: 'exact_match',
    details: {
      expected,
      actual: response.substring(0, 200),
      matchInfo: isMatch
        ? `Exact match${strict ? ' (strict)' : ' (normalized)'}`
        : `No match${strict ? ' (strict)' : ' (normalized)'}. Expected "${expected}", got "${response.substring(0, 100)}"`,
    },
  };
}
