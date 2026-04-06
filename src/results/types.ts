export interface RunSnapshot {
  id: string;
  timestamp: string;
  status: 'completed' | 'partial' | 'failed';
  config: {
    models: Array<{ name: string; id: string; provider: string }>;
    parameters: { temperature: number; maxTokens: number };
    openclawBaseUrl: string;
  };
  tasks: Array<{
    name: string;
    category: string;
    prompt: string;
    scoringMethod: string;
  }>;
  results: Array<{
    model: string;
    taskName: string;
    category: string;
    score: number | null;
    response: string;
    scoringMethod: string | null;
    scoringDetails: Record<string, unknown> | null;
    latencyMs: number | null;
    promptTokens: number | null;
    completionTokens: number | null;
  }>;
  summary: {
    perModel: Record<string, { meanScore: number; tasksCompleted: number; tasksFailed: number }>;
    perCategory: Record<string, Record<string, number | null>>;
  };
}

export interface RunListEntry {
  rowNumber: number;
  id: string;
  date: string;
  models: string[];
  taskCount: number;
  status: string;
}

export interface CategoryRollup {
  category: string;
  taskCount: number;
  scores: Map<string, number | null>; // model -> mean score (null if all tasks null)
  judgeScores?: Map<string, number | null>; // model -> mean judge score (optional, dual-column mode)
}
