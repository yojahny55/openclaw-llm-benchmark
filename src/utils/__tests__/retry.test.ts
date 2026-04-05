import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withRetry, isTransientError } from '../retry.js';
import type { RetryOptions } from '../retry.js';
import {
  APIError,
  APIConnectionError,
  RateLimitError,
  InternalServerError,
  BadRequestError,
  AuthenticationError,
  NotFoundError,
} from 'openai';

describe('isTransientError', () => {
  it('returns true for APIConnectionError', () => {
    expect(isTransientError(new APIConnectionError({ message: 'conn' }))).toBe(true);
  });

  it('returns true for RateLimitError', () => {
    expect(isTransientError(new RateLimitError(429, undefined, 'rate', undefined))).toBe(true);
  });

  it('returns true for InternalServerError', () => {
    expect(isTransientError(new InternalServerError(500, undefined, 'ise', undefined))).toBe(true);
  });

  it('returns true for APIError with status 502', () => {
    expect(isTransientError(new APIError(502, undefined, 'bad gw', undefined))).toBe(true);
  });

  it('returns true for APIError with status 503', () => {
    expect(isTransientError(new APIError(503, undefined, 'unavail', undefined))).toBe(true);
  });

  it('returns false for BadRequestError', () => {
    expect(isTransientError(new BadRequestError(400, undefined, 'bad', undefined))).toBe(false);
  });

  it('returns false for AuthenticationError', () => {
    expect(isTransientError(new AuthenticationError(401, undefined, 'auth', undefined))).toBe(false);
  });

  it('returns false for NotFoundError', () => {
    expect(isTransientError(new NotFoundError(404, undefined, 'nf', undefined))).toBe(false);
  });

  it('returns false for generic Error', () => {
    expect(isTransientError(new Error('random'))).toBe(false);
  });

  it('returns false for non-Error values', () => {
    expect(isTransientError('string error')).toBe(false);
    expect(isTransientError(null)).toBe(false);
  });
});

describe('withRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const defaultOptions: RetryOptions = {
    maxAttempts: 3,
    baseDelayMs: 1000,
  };

  it('calls fn once on success and returns result', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const result = await withRetry(fn, defaultOptions);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries up to maxAttempts on transient error then throws', async () => {
    const transientErr = new APIConnectionError({ message: 'conn' });
    const fn = vi.fn().mockRejectedValue(transientErr);

    const promise = withRetry(fn, defaultOptions);
    // Attach rejection handler early to avoid unhandled rejection
    const resultPromise = promise.catch((e: Error) => e);

    // Advance through retry delays
    await vi.advanceTimersByTimeAsync(1000); // delay after attempt 1
    await vi.advanceTimersByTimeAsync(2000); // delay after attempt 2

    const error = await resultPromise;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('conn');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('throws immediately on permanent error without retrying', async () => {
    const permanentErr = new BadRequestError(400, undefined, 'bad', undefined);
    const fn = vi.fn().mockRejectedValue(permanentErr);

    await expect(withRetry(fn, defaultOptions)).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('calls onRetry callback before each retry with attempt number and error', async () => {
    const transientErr = new RateLimitError(429, undefined, 'rate', undefined);
    const fn = vi.fn()
      .mockRejectedValueOnce(transientErr)
      .mockRejectedValueOnce(transientErr)
      .mockResolvedValueOnce('ok');

    const onRetry = vi.fn();

    const promise = withRetry(fn, { ...defaultOptions, onRetry });

    await vi.advanceTimersByTimeAsync(1000); // delay after attempt 1
    await vi.advanceTimersByTimeAsync(2000); // delay after attempt 2

    const result = await promise;
    expect(result).toBe('ok');
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenNthCalledWith(1, 1, expect.any(Error));
    expect(onRetry).toHaveBeenNthCalledWith(2, 2, expect.any(Error));
  });

  it('applies exponential backoff delays (1000, 2000 for base=1000)', async () => {
    const transientErr = new InternalServerError(500, undefined, 'ise', undefined);
    const fn = vi.fn()
      .mockRejectedValueOnce(transientErr)
      .mockRejectedValueOnce(transientErr)
      .mockResolvedValueOnce('ok');

    const promise = withRetry(fn, defaultOptions);

    // After 999ms, attempt 2 should NOT have been called yet
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);

    // After 1ms more (total 1000ms), attempt 2 fires
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);

    // After 1999ms more, attempt 3 should NOT have been called yet
    await vi.advanceTimersByTimeAsync(1999);
    expect(fn).toHaveBeenCalledTimes(2);

    // After 1ms more (total 2000ms for second delay), attempt 3 fires
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(3);

    const result = await promise;
    expect(result).toBe('ok');
  });

  it('succeeds on second attempt after transient error', async () => {
    const transientErr = new APIConnectionError({ message: 'conn' });
    const fn = vi.fn()
      .mockRejectedValueOnce(transientErr)
      .mockResolvedValueOnce('recovered');

    const promise = withRetry(fn, defaultOptions);
    await vi.advanceTimersByTimeAsync(1000);

    const result = await promise;
    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
