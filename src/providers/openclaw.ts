import OpenAI from 'openai';
import type { LLMProvider } from './types.js';
import type { CompletionRequest, CompletionResponse } from '../types/index.js';

export class OpenClawProvider implements LLMProvider {
  private client: OpenAI;

  constructor(baseURL: string, apiKey: string) {
    this.client = new OpenAI({ baseURL, apiKey, maxRetries: 0 });
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const start = performance.now();

    let response;
    try {
      response = await this.client.chat.completions.create({
        model: request.model,
        messages: request.messages,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`[${request.model}] ${message}`);
    }

    const latencyMs = Math.round(performance.now() - start);

    const choice = response.choices[0];
    return {
      content: choice?.message?.content ?? '',
      model: response.model,
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
      },
      latencyMs,
    };
  }
}
