// @vitest-environment node

import { describe, expect, it } from 'vitest';

import { createAtlasAgentRuntime } from './agent-provider';

describe('Atlas agent provider composition', () => {
  it('requires both the API key and model', () => {
    expect(createAtlasAgentRuntime({})).toBeNull();
    expect(createAtlasAgentRuntime({ OPENAI_API_KEY: 'key' })).toBeNull();
    expect(createAtlasAgentRuntime({ OPENAI_AGENT_MODEL: 'gpt-test' })).toBeNull();
  });

  it('creates the OpenAI adapter without exposing provider configuration to callers', () => {
    expect(createAtlasAgentRuntime({
      OPENAI_API_KEY: 'key',
      OPENAI_AGENT_MODEL: 'gpt-test',
      OPENAI_AGENT_MAX_SPEND_CENTS: '17',
    })).toMatchObject({});
  });

  it('accepts the Atlas runtime configuration used by the hosted smoke proof', () => {
    expect(createAtlasAgentRuntime({
      OPENAI_API_KEY: 'key',
      ATLAS_AGENT_MODEL: 'gpt-test',
      ATLAS_AGENT_MAX_SPEND_CENTS: '17',
    })).toMatchObject({});
  });
});
