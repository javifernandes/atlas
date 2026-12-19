import { describe, expect, it, vi } from 'vitest';
import { withInvocationContext } from '@ontahi/core/runtime/server';

import type { AgentRuntime } from '../agents/agent-runtime';
import { atlasWorkspaceRef } from '../model/workspace-administration';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';
import { createAtlasOntahiApplication } from './atlas-application';

const workspaceId = '00000000-0000-4000-8000-000000000137';
const itemId = 'atlas:atlas-model/agent-run';

const applicationWith = (runtime?: AgentRuntime) =>
  createAtlasOntahiApplication(
    [
      normalizeAtlasSourceRecord({
        path: 'atlas/items/agent-run.md',
        content: '---\nid: atlas-model/agent-run\ntitle: Agent Run\nkind: concept\nstatus: active\n---\n\nAgent runs execute bounded work.',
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
        atlas.application.graph.entities.AtlasWorkspace.domain.proposeItemChange,
        {
          workspace: atlasWorkspaceRef(workspaceId),
          itemId,
          instruction: 'Clarify that runs are durable.',
          selection: 'Agent runs execute bounded work.',
        },
      ),
  );

const waitForTerminalRun = async (atlas: ReturnType<typeof applicationWith>) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const [run] = await atlas.listItemChangeProposalTaskRuns(itemId);
    if (run && ['cancelled', 'completed', 'failed'].includes(run.status)) return run;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for the Plan Agent Task Run.');
};

describe('AtlasWorkspace.proposeItemChange', () => {
  it('persists one structured Item change proposal as a durable Task Run', async () => {
    const start = vi.fn(async () => ({
      ref: { runtime: 'fixture-agent', runId: 'session-1', turnId: 'turn-1' },
      events: [],
      outcome: { status: 'completed' as const, output: '<atlas-proposal>{"summary":"Clarify durability.","proposedContent":"Revised source"}</atlas-proposal>' },
    }));
    const atlas = applicationWith({ start });

    await expect(invoke(atlas)).resolves.toMatchObject({
      ok: true,
      value: { status: 'queued' },
    });
    const terminal = await waitForTerminalRun(atlas);
    expect(terminal.status, JSON.stringify(terminal)).toBe('completed');
    await expect(atlas.getItemChangeProposalTaskRun(terminal.runId)).resolves.toMatchObject({
      status: 'completed',
      result: {
        provider: 'fixture-agent',
        providerSessionId: 'session-1',
        providerTurnId: 'turn-1',
        status: 'completed',
        summary: 'Clarify durability.',
        proposedContent: 'Revised source',
      },
    });
    expect(start).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { atlasItemId: itemId, atlasWorkspaceId: workspaceId },
      task: expect.stringContaining('<atlas-item>'),
    }));
    await expect(atlas.listItemChangeProposalTaskRuns(itemId)).resolves.toEqual([
      expect.objectContaining({
        status: 'completed',
        subject: { type: 'atlas-item', id: itemId },
        taskId: 'atlas.workspace.propose-item-change',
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
