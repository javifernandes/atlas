import { APIConnectionError, APIConnectionTimeoutError, APIError } from 'openai';
import { describe, expect, it } from 'vitest';

import { observedMarker, smokeError } from './atlas-agent-smoke-error';

const sentinel = 'synthetic-private-value';
const apiError = (status: number, code?: string) =>
  new APIError(status, { code, message: sentinel }, undefined, new Headers());

describe('concurrent smoke error report', () => {
  it('accepts only an exact generated marker on the final output line', () => {
    const markers = ['first-marker', 'second-marker'];

    expect(observedMarker('Preparing the workspace.\nfirst-marker', markers)).toBe('first-marker');
    expect(observedMarker('first-marker\nUnexpected trailing text', markers)).toBeNull();
    expect(observedMarker('The marker was first-marker.', markers)).toBeNull();
  });

  it.each([
    ['connection', new APIConnectionError({ cause: new Error(sentinel) }), 'network'],
    ['timeout', new APIConnectionTimeoutError(), 'network'],
    ['unauthorized', apiError(401), 'authentication'],
    ['key code', apiError(400, 'invalid_api_key'), 'authentication'],
    ['model code', apiError(404, 'model_not_found'), 'model'],
    ['generic 404', apiError(404), 'unknown'],
    ['permission', apiError(403), 'unknown'],
    ['unrecognized code', apiError(400, sentinel), 'unknown'],
    ['message only', new Error('401 model_not_found'), 'unknown'],
    ['no metadata', null, 'unknown'],
  ] as const)('%s', (_, error, category) => {
    const report = smokeError(error, 'marker', 42);
    expect(JSON.stringify(report, null, 2).includes(sentinel)).toBe(false);
    expect(report).toStrictEqual({
      sessionId: null,
      turnId: null,
      status: 'error',
      errorCategory: category,
      expected: 'marker',
      observed: null,
      latencyMs: 42,
    });
  });
});
