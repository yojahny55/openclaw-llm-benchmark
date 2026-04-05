import type { Task } from '../tasks/schema.js';
import type { ScoringResult } from './types.js';
import { scoreExactMatch } from './methods/exact-match.js';
import { scoreContains } from './methods/contains.js';
import { scoreRegex } from './methods/regex.js';
import { scoreConstraintCheck } from './methods/constraint-check.js';

export function scoreResponse(task: Task, response: string): ScoringResult {
  switch (task.scoring_method) {
    case 'exact_match':
      return scoreExactMatch(response, task.expected_output, task.strict ?? false);
    case 'contains':
      return scoreContains(response, task.expected_output);
    case 'regex':
      return scoreRegex(response, task.expected_pattern);
    case 'constraint_check':
      return scoreConstraintCheck(response, task.constraints);
    default: {
      const _exhaustive: never = task;
      throw new Error(`Unknown scoring method: ${(_exhaustive as any).scoring_method}`);
    }
  }
}
