export interface CompletionRequest {
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  maxTokens: number;
}

export interface CompletionResponse {
  content: string;
  model: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
  };
  latencyMs: number;
}

export interface ModelConfig {
  name: string;
  id: string;
  provider: string;
}

export interface RunConfig {
  models: ModelConfig[];
  openclawBaseUrl: string;
  openclawApiKey: string;
  defaults: {
    temperature: number;
    maxTokens: number;
  };
}

export interface TaskResult {
  id: string;
  runId: string;
  model: string;
  taskName: string;
  prompt: string;
  response: string;
  score: number | null;
  scoringMethod?: string;
  scoringDetails?: string;  // JSON string of ScoringDetails
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  createdAt: string;
  judgeScore?: number | null;
  judgeModel?: string | null;
  judgeDetails?: string | null;
}
