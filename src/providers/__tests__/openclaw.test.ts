import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the openai module before importing the provider
const mockCreate = vi.fn();
let constructorArgs: any[] = [];

vi.mock('openai', () => {
  class MockOpenAI {
    chat = {
      completions: {
        create: mockCreate,
      },
    };
    constructor(config: any) {
      constructorArgs.push(config);
    }
  }
  return { default: MockOpenAI };
});

import { OpenClawProvider } from '../openclaw.js';
import type { CompletionRequest } from '../../types/index.js';

describe('OpenClawProvider', () => {
  let provider: OpenClawProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    constructorArgs = [];
    provider = new OpenClawProvider('https://api.openclaw.test/v1', 'test-api-key');
  });

  it('passes baseURL and apiKey to OpenAI constructor', () => {
    expect(constructorArgs[0]).toEqual({
      baseURL: 'https://api.openclaw.test/v1',
      apiKey: 'test-api-key',
      maxRetries: 0,
    });
  });

  it('calls chat.completions.create with correct parameters', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'Test response' } }],
      model: 'gpt-4o',
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    });

    const request: CompletionRequest = {
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'Hello' }],
      temperature: 0.7,
      maxTokens: 1024,
    };

    await provider.complete(request);

    expect(mockCreate).toHaveBeenCalledWith({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'Hello' }],
      temperature: 0.7,
      max_tokens: 1024,
    });
  });

  it('returns CompletionResponse with content, model, usage, and latencyMs', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: '4' } }],
      model: 'gpt-4o',
      usage: { prompt_tokens: 15, completion_tokens: 1 },
    });

    const request: CompletionRequest = {
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'What is 2+2?' }],
      temperature: 0,
      maxTokens: 100,
    };

    const response = await provider.complete(request);

    expect(response.content).toBe('4');
    expect(response.model).toBe('gpt-4o');
    expect(response.usage.promptTokens).toBe(15);
    expect(response.usage.completionTokens).toBe(1);
    expect(typeof response.latencyMs).toBe('number');
    expect(response.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('throws descriptive error with model name on API failure', async () => {
    mockCreate.mockRejectedValueOnce(new Error('API rate limit exceeded'));

    const request: CompletionRequest = {
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'Hello' }],
      temperature: 0,
      maxTokens: 100,
    };

    await expect(provider.complete(request)).rejects.toThrow('[gpt-4o] API rate limit exceeded');
  });

  it('handles empty response (choice[0] missing content)', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: null } }],
      model: 'gpt-4o',
      usage: { prompt_tokens: 10, completion_tokens: 0 },
    });

    const request: CompletionRequest = {
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'Hello' }],
      temperature: 0,
      maxTokens: 100,
    };

    const response = await provider.complete(request);
    expect(response.content).toBe('');
  });

  it('handles missing usage data gracefully', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'Hello' } }],
      model: 'gpt-4o',
      usage: undefined,
    });

    const request: CompletionRequest = {
      model: 'gpt-4o',
      messages: [{ role: 'user', content: 'Hello' }],
      temperature: 0,
      maxTokens: 100,
    };

    const response = await provider.complete(request);
    expect(response.usage.promptTokens).toBe(0);
    expect(response.usage.completionTokens).toBe(0);
  });
});
