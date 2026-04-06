import OpenAI from 'openai';
import { z } from 'zod';
import { zodResponseFormat } from 'openai/helpers/zod';
import type { JudgeResult, JudgeRequest } from './types.js';
import { resolveRubric } from './rubrics.js';
import { buildJudgeSystemPrompt, buildJudgeUserMessage } from './prompt.js';

// Judge response schema — MUST be z.object(), not z.discriminatedUnion()
// (openai SDK limitation noted in STATE.md)
const JudgeResponseSchema = z.object({
  score: z.number().int().min(1).max(5),
  reasoning: z.string(),
});

export async function judgeResponse(
  request: JudgeRequest,
  judgeModel: string,
  client: OpenAI,
  options?: { temperature?: number },
): Promise<JudgeResult | null> {
  try {
    const resolved = resolveRubric(request.taskCategory, request.rubric);
    const systemPrompt = buildJudgeSystemPrompt(resolved.text);
    const userMessage = buildJudgeUserMessage(request.taskPrompt, request.modelResponse);

    const completion = await client.chat.completions.parse({
      model: judgeModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      temperature: options?.temperature ?? 0,
      response_format: zodResponseFormat(JudgeResponseSchema, 'judge_result'),
    });

    const parsed = completion.choices[0]?.message?.parsed;
    if (parsed) {
      return {
        score: parsed.score,
        reasoning: parsed.reasoning,
        judgeModel,
        rubricUsed: resolved.source,
      };
    }

    // Fallback: extract JSON from content string
    const content = completion.choices[0]?.message?.content;
    if (content) {
      const fallback = extractJsonFallback(content);
      if (fallback) {
        return {
          score: fallback.score,
          reasoning: fallback.reasoning,
          judgeModel,
          rubricUsed: resolved.source,
        };
      }
    }

    console.error(`[judge] No parseable response from ${judgeModel}`);
    return null;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[judge] Error calling ${judgeModel}: ${msg}`);
    return null;
  }
}

function extractJsonFallback(content: string): { score: number; reasoning: string } | null {
  // Try to find a JSON object in the response
  const match = content.match(/\{[\s\S]*?"score"\s*:\s*\d+[\s\S]*?\}/);
  if (!match) return null;
  try {
    const obj: unknown = JSON.parse(match[0]);
    const result = JudgeResponseSchema.safeParse(obj);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
