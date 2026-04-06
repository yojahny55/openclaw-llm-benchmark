export interface JudgeResult {
  score: number;        // 1-5 integer
  reasoning: string;    // LLM's chain-of-thought explanation
  judgeModel: string;   // Which model performed the judging
  rubricUsed: 'task' | 'category-default';  // Which rubric source was used
}

export interface JudgeRequest {
  taskPrompt: string;     // Original task prompt sent to the model
  taskCategory: string;   // Category for default rubric fallback
  modelResponse: string;  // The model's response being judged
  rubric: string | undefined;  // Task-level rubric (undefined = use category default)
}
