import type { ScoringResult } from '../types.js';
import type { ConstraintRule } from '../../tasks/schema.js';

interface ConstraintResult {
  type: string;
  passed: boolean;
  info: string;
}

function evaluateConstraint(response: string, constraint: ConstraintRule): ConstraintResult {
  const { type, value } = constraint;

  switch (type) {
    case 'word_count_min': {
      const count = response.split(/\s+/).filter(Boolean).length;
      const min = Number(value);
      return { type, passed: count >= min, info: `word count ${count} >= ${min}` };
    }
    case 'word_count_max': {
      const count = response.split(/\s+/).filter(Boolean).length;
      const max = Number(value);
      return { type, passed: count <= max, info: `word count ${count} <= ${max}` };
    }
    case 'contains_text': {
      const text = String(value);
      const found = response.includes(text);
      return { type, passed: found, info: `contains "${text}": ${found}` };
    }
    case 'format_regex': {
      const pattern = String(value);
      try {
        const regex = new RegExp(pattern);
        const matches = regex.test(response);
        return { type, passed: matches, info: `matches /${pattern}/: ${matches}` };
      } catch (error) {
        return { type, passed: false, info: `invalid regex /${pattern}/: ${error instanceof Error ? error.message : String(error)}` };
      }
    }
    case 'line_count_min': {
      const count = response.split('\n').length;
      const min = Number(value);
      return { type, passed: count >= min, info: `line count ${count} >= ${min}` };
    }
    case 'line_count_max': {
      const count = response.split('\n').length;
      const max = Number(value);
      return { type, passed: count <= max, info: `line count ${count} <= ${max}` };
    }
    default: {
      return { type, passed: false, info: `unknown constraint type: ${type}` };
    }
  }
}

export function scoreConstraintCheck(response: string, constraints: ConstraintRule[]): ScoringResult {
  const results = constraints.map(c => evaluateConstraint(response, c));
  const passedCount = results.filter(r => r.passed).length;
  const totalCount = results.length;
  const score = Math.round((passedCount / totalCount) * 5);

  const matchInfo = results
    .map(r => `${r.passed ? 'PASS' : 'FAIL'}: ${r.type} - ${r.info}`)
    .join('\n');

  const constraintSummary = constraints
    .map(c => `${c.type}=${c.value}${c.description ? ` (${c.description})` : ''}`)
    .join(', ');

  return {
    score,
    pass: score >= 3,
    method: 'constraint_check',
    details: {
      expected: constraintSummary,
      actual: response.substring(0, 200),
      matchInfo: `${passedCount}/${totalCount} constraints passed\n${matchInfo}`,
    },
  };
}
