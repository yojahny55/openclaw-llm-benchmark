export const DEFAULT_RUBRICS: Record<string, string> = {
  reasoning: `Evaluate the response's logical reasoning quality.
Score 1: Completely wrong logic, incorrect conclusion, or off-topic response that ignores the reasoning task.
Score 3: Partially correct reasoning with notable logical gaps, missing steps, or an incomplete conclusion.
Score 5: Flawless logical reasoning with clear step-by-step thinking leading to the correct conclusion.`,

  coding: `Evaluate the code quality and correctness.
Score 1: Non-functional code, completely wrong approach, or response that does not contain code when code was requested.
Score 3: Partially working code with bugs, missing edge cases, or significant style issues.
Score 5: Clean, correct, and complete code that fully solves the problem with appropriate error handling.`,

  instruction_following: `Evaluate how well the response follows the given instructions.
Score 1: Ignores instructions entirely, produces irrelevant output, or violates explicit constraints.
Score 3: Partially follows instructions but misses key requirements or deviates from the specified format.
Score 5: Precisely follows all instructions with appropriate format, length, and content as specified.`,

  general_knowledge: `Evaluate the factual accuracy and completeness of the response.
Score 1: Contains major factual errors, fabricated information, or is completely wrong.
Score 3: Partially correct but missing important details, contains minor inaccuracies, or is shallow.
Score 5: Factually accurate, comprehensive, and well-articulated response covering key aspects.`,
};

const GENERIC_FALLBACK = `Evaluate the overall quality of the response.
Score 1: Completely wrong, off-topic, or useless response.
Score 3: Partially correct or helpful but with notable issues.
Score 5: Excellent response that fully addresses the task.`;

export interface ResolvedRubric {
  text: string;
  source: 'task' | 'category-default';
}

export function resolveRubric(taskCategory: string, taskRubric: string | undefined): ResolvedRubric {
  if (taskRubric) {
    return { text: taskRubric, source: 'task' };
  }
  return {
    text: DEFAULT_RUBRICS[taskCategory] ?? GENERIC_FALLBACK,
    source: 'category-default',
  };
}
