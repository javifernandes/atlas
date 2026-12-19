import { APIConnectionError, APIError } from 'openai';

function errorCategory(error: unknown) {
  if (error instanceof APIConnectionError) return 'network';
  if (!(error instanceof APIError)) return 'unknown';
  if (error.status === 401 || error.code === 'invalid_api_key') return 'authentication';
  if (error.code === 'model_not_found') return 'model';
  return 'unknown';
}

export const smokeError = (error: unknown, expected: string, latencyMs: number) => ({
  sessionId: null,
  turnId: null,
  status: 'error',
  errorCategory: errorCategory(error),
  expected,
  observed: null,
  latencyMs,
});
