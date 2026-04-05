import type { ScoringResult } from '../types.js';

export function scoreRegex(response: string, pattern: string): ScoringResult {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern);
  } catch (error) {
    return {
      score: 0,
      pass: false,
      method: 'regex',
      details: {
        expected: pattern,
        actual: response.substring(0, 200),
        matchInfo: `Invalid regex pattern: ${error instanceof Error ? error.message : String(error)}`,
      },
    };
  }

  const isMatch = regex.test(response);
  const score = isMatch ? 5 : 0;

  return {
    score,
    pass: score >= 3,
    method: 'regex',
    details: {
      expected: pattern,
      actual: response.substring(0, 200),
      matchInfo: isMatch
        ? `Response matches pattern /${pattern}/`
        : `Response does not match pattern /${pattern}/`,
    },
  };
}
