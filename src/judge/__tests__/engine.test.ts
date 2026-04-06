import { describe, it, expect, vi } from 'vitest';
import type OpenAI from 'openai';
import { judgeResponse } from '../engine.js';
import type { JudgeRequest } from '../types.js';

function createMockClient(parseFn: (...args: unknown[]) => unknown) {
  return {
    chat: {
      completions: {
        parse: vi.fn(parseFn),
      },
    },
  } as unknown as OpenAI;
}

const baseRequest: JudgeRequest = {
  taskPrompt: 'Write a function that adds two numbers',
  taskCategory: 'coding',
  modelResponse: 'function add(a, b) { return a + b; }',
  rubric: undefined,
};

describe('judgeResponse', () => {
  it('returns JudgeResult with score and reasoning on valid structured output', async () => {
    const client = createMockClient(() =>
      Promise.resolve({
        choices: [{ message: { parsed: { score: 4, reasoning: 'Good response' }, content: null } }],
      }),
    );

    const result = await judgeResponse(baseRequest, 'gpt-4o', client);
    expect(result).not.toBeNull();
    expect(result!.score).toBe(4);
    expect(result!.reasoning).toBe('Good response');
    expect(result!.judgeModel).toBe('gpt-4o');
  });

  it('returns null when openai client throws an error', async () => {
    const client = createMockClient(() => Promise.reject(new Error('API timeout')));

    const result = await judgeResponse(baseRequest, 'gpt-4o', client);
    expect(result).toBeNull();
  });

  it('returns null when LLM returns malformed content (no valid JSON)', async () => {
    const client = createMockClient(() =>
      Promise.resolve({
        choices: [{ message: { parsed: null, content: 'I cannot evaluate this' } }],
      }),
    );

    const result = await judgeResponse(baseRequest, 'gpt-4o', client);
    expect(result).toBeNull();
  });

  it('extracts score from content via regex fallback when parsed is null but content has JSON', async () => {
    const client = createMockClient(() =>
      Promise.resolve({
        choices: [{ message: { parsed: null, content: '{"score": 3, "reasoning": "ok"}' } }],
      }),
    );

    const result = await judgeResponse(baseRequest, 'gpt-4o', client);
    expect(result).not.toBeNull();
    expect(result!.score).toBe(3);
    expect(result!.reasoning).toBe('ok');
  });

  it('uses temperature 0 by default', async () => {
    const parseFn = vi.fn(() =>
      Promise.resolve({
        choices: [{ message: { parsed: { score: 4, reasoning: 'Good' }, content: null } }],
      }),
    );
    const client = { chat: { completions: { parse: parseFn } } } as unknown as OpenAI;

    await judgeResponse(baseRequest, 'gpt-4o', client);

    expect(parseFn).toHaveBeenCalledOnce();
    const callArgs = parseFn.mock.calls[0]![0] as Record<string, unknown>;
    expect(callArgs.temperature).toBe(0);
  });

  it('sets rubricUsed to "task" when task rubric is provided', async () => {
    const client = createMockClient(() =>
      Promise.resolve({
        choices: [{ message: { parsed: { score: 5, reasoning: 'Perfect' }, content: null } }],
      }),
    );

    const requestWithRubric: JudgeRequest = { ...baseRequest, rubric: 'Custom rubric' };
    const result = await judgeResponse(requestWithRubric, 'gpt-4o', client);
    expect(result).not.toBeNull();
    expect(result!.rubricUsed).toBe('task');
  });

  it('sets rubricUsed to "category-default" when no task rubric', async () => {
    const client = createMockClient(() =>
      Promise.resolve({
        choices: [{ message: { parsed: { score: 3, reasoning: 'OK' }, content: null } }],
      }),
    );

    const result = await judgeResponse(baseRequest, 'gpt-4o', client);
    expect(result).not.toBeNull();
    expect(result!.rubricUsed).toBe('category-default');
  });
});
