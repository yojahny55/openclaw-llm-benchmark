import type { CompletionRequest, CompletionResponse } from '../types/index.js';

export type { CompletionRequest, CompletionResponse };

export interface LLMProvider {
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}
