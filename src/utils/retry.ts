import {
  APIError,
  APIConnectionError,
  RateLimitError,
  InternalServerError,
} from 'openai';

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  onRetry?: (attempt: number, error: Error) => void;
}

export function isTransientError(error: unknown): boolean {
  if (error instanceof APIConnectionError) return true;
  if (error instanceof RateLimitError) return true;
  if (error instanceof InternalServerError) return true;
  if (
    error instanceof APIError &&
    error.status !== undefined &&
    error.status >= 500 &&
    error.status <= 503
  ) {
    return true;
  }
  return false;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === options.maxAttempts || !isTransientError(error)) {
        throw lastError;
      }
      const delay = options.baseDelayMs * Math.pow(2, attempt - 1);
      options.onRetry?.(attempt, lastError);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw lastError!;
}
