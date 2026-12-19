import { describe, expect, it, vi } from 'vitest';
import { withInvocationContext } from '@ontahi/core/runtime/server';

import type { AgentRuntime } from '../agents/agent-runtime';
import { atlasWorkspaceRef } from '../model/workspace-administration';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';
import { createAtlasOntahiApplication } from './atlas-application';

const workspaceId = '00000000-0000-4000-8000-000000000137';
const planId = 'plan:atlas://plans/166-agent-runtime';

const applicationWith = (runtime?: AgentRuntime) =>
  createAtlasOntahiApplication(
    [
      normalizeAtlasSourceRecord({
        path: 'plans/current/166-agent-runtime.md',
        content: '# 166. Agent Runtime\n\nStatus: current\n\nImplement bounded agent work.',
        source: 'atlas',
        sourceRepository: 'javifernandes/atlas',
        sourceRevision: 'test-revision',
        sourceRevisionKind: 'git',
      }),
    ],
    { agentRuntime: runtime },
  );

const invoke = (atlas: ReturnType<typeof applicationWith>) =>
  withInvocationContext(
    { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
    () =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.AtlasWorkspace.domain.startPlanAgent,
        {
          workspace: atlasWorkspaceRef(workspaceId),
          planId,
          task: 'Produce one bounded implementation proof.',
        },
      ),
  );

const waitForTerminalRun = async (atlas: ReturnType<typeof applicationWith>) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const [run] = await atlas.listPlanAgentTaskRuns(planId);
    if (run && ['cancelled', 'completed', 'failed'].includes(run.status)) return run;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for the Plan Agent Task Run.');
};

describe('AtlasWorkspace.startPlanAgent', () => {
  it('runs through the injected provider and persists one Plan-subject Task Run', async () => {
    const start = vi.fn(async () => ({
      ref: { runtime: 'fixture-agent', runId: 'session-1', turnId: 'turn-1' },
      events: [],
      outcome: { status: 'completed' as const, output: 'Proof complete.' },
    }));
    const atlas = applicationWith({ start });

    await expect(invoke(atlas)).resolves.toMatchObject({
      ok: true,
      value: { status: 'queued' },
    });
    const terminal = await waitForTerminalRun(atlas);
    expect(terminal).toMatchObject({ status: 'completed' });
    await expect(atlas.getPlanAgentTaskRun(terminal.runId)).resolves.toMatchObject({
      status: 'completed',
      result: {
        provider: 'fixture-agent',
        providerSessionId: 'session-1',
        providerTurnId: 'turn-1',
        status: 'completed',
        output: 'Proof complete.',
      },
    });
    expect(start).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { atlasPlanId: planId, atlasWorkspaceId: workspaceId },
      task: expect.stringContaining('<atlas-plan>'),
    }));
    await expect(atlas.listPlanAgentTaskRuns(planId)).resolves.toEqual([
      expect.objectContaining({
        status: 'completed',
        subject: { type: 'atlas-plan', id: planId },
        taskId: 'atlas.workspace.start-plan-agent',
      }),
    ]);
  });

  it('fails without calling a provider when the runtime is unavailable', async () => {
    const atlas = applicationWith();
    await expect(invoke(atlas)).resolves.toMatchObject({ ok: true, value: { status: 'queued' } });
    await expect(waitForTerminalRun(atlas)).resolves.toMatchObject({
      status: 'failed',
      error: { message: expect.stringContaining('No agent runtime is configured') },
    });
  });
});
