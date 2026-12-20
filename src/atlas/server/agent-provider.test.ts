// @vitest-environment node

import { describe, expect, it } from 'vitest';

import { createAtlasAgentRuntime, isAtlasAgentWorkspaceEnabled } from './agent-provider';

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

describe('Atlas agent Workspace admission', () => {
  it('permits every Workspace only in development', () => {
    expect(isAtlasAgentWorkspaceEnabled('workspace-1', { NODE_ENV: 'development' })).toBe(true);
  });

  it('defaults closed outside development and matches exact configured Workspace IDs', () => {
    expect(isAtlasAgentWorkspaceEnabled('workspace-1', { NODE_ENV: 'production' })).toBe(false);
    expect(isAtlasAgentWorkspaceEnabled('workspace-1', {
      NODE_ENV: 'production',
      ATLAS_AGENT_ENABLED_WORKSPACE_IDS: 'workspace-2, workspace-1 ',
    })).toBe(true);
    expect(isAtlasAgentWorkspaceEnabled('workspace', {
      NODE_ENV: 'production',
      ATLAS_AGENT_ENABLED_WORKSPACE_IDS: 'workspace-1',
    })).toBe(false);
  });
});
