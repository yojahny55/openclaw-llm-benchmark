import type { ScoringResult } from '../types.js';
import { normalize } from '../normalize.js';

export function scoreContains(response: string, expected: string): ScoringResult {
  const normalizedResponse = normalize(response);
  const normalizedExpected = normalize(expected);

  const isMatch = normalizedResponse.includes(normalizedExpected);
  const score = isMatch ? 5 : 0;

  return {
    score,
    pass: score >= 3,
    method: 'contains',
    details: {
      expected,
      actual: response.substring(0, 200),
      matchInfo: isMatch
        ? `Response contains "${expected}" (normalized)`
        : `Response does not contain "${expected}" (normalized)`,
    },
  };
}
