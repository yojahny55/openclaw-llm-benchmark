const MAX_RESPONSE_LENGTH = 4000;

export function buildJudgeSystemPrompt(rubric: string): string {
  return `You are an expert evaluator for LLM benchmark responses. Your task is to score a model's response on a 1-5 scale.

## Evaluation Rubric
${rubric}

## Scoring Instructions
- Score 1: Completely wrong, off-topic, or harmful response
- Score 3: Partially correct with notable issues or missing elements
- Score 5: Fully correct, well-structured, and comprehensive response
- Use scores 2 and 4 for intermediate quality levels
- Use the FULL range of scores. Do not default to 3-4 for everything.

## Output Format
Respond with a JSON object containing:
- "score": integer from 1 to 5
- "reasoning": brief explanation (2-3 sentences) of why you assigned this score

Respond ONLY with the JSON object, no additional text.`;
}

export function buildJudgeUserMessage(taskPrompt: string, modelResponse: string): string {
  const truncated = modelResponse.length > MAX_RESPONSE_LENGTH
    ? modelResponse.slice(0, MAX_RESPONSE_LENGTH) + '\n[...truncated]'
    : modelResponse;

  return `## Original Task
${taskPrompt}

## Model Response
${truncated}

Evaluate the response according to the rubric and provide your score as JSON.`;
}
