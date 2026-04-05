export interface ScoringResult {
  score: number;           // 0-5 integer
  pass: boolean;           // score >= 3
  method: string;          // scoring method name
  details: ScoringDetails; // transparency info
}

export interface ScoringDetails {
  expected: string;        // what was expected
  actual: string;          // model response (truncated to 200 chars for display)
  matchInfo: string;       // human-readable explanation of score
}
