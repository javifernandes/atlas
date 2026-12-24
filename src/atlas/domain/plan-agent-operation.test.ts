import { describe, expect, it, vi } from 'vitest';
import { withInvocationContext } from '@ontahi/core/runtime/server';
import { query } from '@ontahi/core';
import { Effect } from 'effect';

import type { AgentRuntime } from '../agents/agent-runtime';
import { atlasWorkspaceRef } from '../model/workspace-administration';
import { atlasItemChangeProposalRef } from '../model/workspace-agent-run';
import { normalizeAtlasSourceRecord } from '../sources/normalized-source';
import { createAtlasOntahiApplication } from './atlas-application';
import type { AtlasChangeDeliveryPublisher } from '../sources/change-delivery-publisher';

const workspaceId = '00000000-0000-4000-8000-000000000137';
const itemId = 'atlas:atlas-model/agent-run';

const applicationWith = (
  runtime?: AgentRuntime,
  workspaceProjection?: NonNullable<
    Parameters<typeof createAtlasOntahiApplication>[1]
  >['workspaceProjection'],
  agentWorkspaceEnabled: (workspaceId: string) => boolean = () => true,
  changeDeliveryPublisher?: AtlasChangeDeliveryPublisher,
) =>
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
    {
      agentRuntime: runtime,
      agentWorkspaceEnabled,
      workspaceProjection,
      changeDeliveryPublisher,
      loadedSourceRevisions: [{
        id: 'atlas:markdown:test-revision',
        sourceId: 'atlas',
        repository: 'javifernandes/atlas',
        authority: 'markdown',
        revision: 'test-revision',
        revisionKind: 'git',
        observedAt: '2026-12-20T00:00:00.000Z',
      }],
    },
  );

const invoke = (atlas: ReturnType<typeof applicationWith>, targetItemId = itemId) =>
  withInvocationContext(
    { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
    () =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.AtlasWorkspace.domain.proposeItemChange,
        {
          workspace: atlasWorkspaceRef(workspaceId),
          itemId: targetItemId,
          instruction: 'Clarify that runs are durable.',
          selection: 'Agent runs execute bounded work.',
          anchorType: 'text_range',
          anchorKey: 'markdown:paragraph-1',
          anchorMetadataJson: '{"exact":"Agent runs execute bounded work."}',
        },
      ),
  );

const waitForTerminalRun = async (atlas: ReturnType<typeof applicationWith>, targetItemId = itemId) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const [run] = await atlas.listItemChangeProposalTaskRuns(targetItemId);
    if (run && ['cancelled', 'completed', 'failed'].includes(run.status)) return run;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('Timed out waiting for the Plan Agent Task Run.');
};

const acceptProposal = (
  atlas: ReturnType<typeof applicationWith>,
  proposalId: string,
) =>
  withInvocationContext(
    { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
    () =>
      atlas.application.invokeOperation(
        atlas.application.graph.entities.AtlasWorkspace.domain.acceptItemChangeProposal,
        { workspace: atlasWorkspaceRef(workspaceId), proposalId },
      ),
  );

const publishOutboundChange = (
  atlas: ReturnType<typeof applicationWith>,
  outboundChangeId: string,
) => withInvocationContext(
  { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
  () => atlas.application.invokeOperation(
    atlas.application.graph.entities.AtlasWorkspace.domain.publishOutboundChange,
    { workspace: atlasWorkspaceRef(workspaceId), outboundChangeId },
  ),
);

describe('AtlasWorkspace.proposeItemChange', () => {
  it('revises the same proposal while retaining the original revision', async () => {
    const response = (content: string) => ({
      ref: { runtime: 'fixture-agent', runId: 'session-1', turnId: 'turn-1' },
      events: [],
      outcome: {
        status: 'completed' as const,
        output: `<atlas-proposal>${JSON.stringify({ summary: content, proposedContent: content })}</atlas-proposal>`,
      },
    });
    const start = vi.fn().mockResolvedValueOnce(response('First draft'))
      .mockResolvedValueOnce(response('Revised draft'));
    const atlas = applicationWith({ start });
    const { application } = atlas;
    const { AtlasItemChangeProposal, AtlasItemChangeProposalRevision } = application.graph.entities;
    const readProposals = () => application.graph.read(query(AtlasItemChangeProposal));

    await invoke(atlas);
    await waitForTerminalRun(atlas);
    const [first] = await readProposals();
    const request = () => withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
      () => application.invokeOperation(AtlasItemChangeProposal.domain.requestRevision, {
        proposal: atlasItemChangeProposalRef(first!.id),
        expectedRevisionId: first!.currentRevisionId,
        feedback: 'Use the second wording.',
      }),
    );
    expect(await request()).toMatchObject({ ok: true, value: { status: 'queued' } });
    await vi.waitFor(async () => {
      expect(await readProposals()).toEqual([
        expect.objectContaining({ id: first!.id, status: 'ready', proposedContent: 'Revised draft' }),
      ]);
    });
    const revisions = await application.graph.read(query(AtlasItemChangeProposalRevision));
    expect(revisions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: first!.currentRevisionId, proposedContent: 'First draft' }),
      expect.objectContaining({
        proposalId: first!.id,
        predecessorId: first!.currentRevisionId,
        requestedByUserId: 'user-1',
        feedback: 'Use the second wording.',
      }),
    ]));
  });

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

  it('accepts a reviewed proposal as one pending outbound Source change', async () => {
    const atlas = applicationWith({
      start: vi.fn(async () => ({
        ref: { runtime: 'fixture-agent', runId: 'session-1', turnId: 'turn-1' },
        events: [],
        outcome: {
          status: 'completed' as const,
          output: '<atlas-proposal>{"summary":"Clarify durability.","proposedContent":"Revised source"}</atlas-proposal>',
        },
      })),
    });

    await invoke(atlas);
    const terminal = await waitForTerminalRun(atlas);
    const completed = await atlas.getItemChangeProposalTaskRun(terminal.runId);
    const proposalId = (completed?.result as { proposalId: string }).proposalId;

    const accepted = await acceptProposal(atlas, proposalId);
    expect(accepted, JSON.stringify(accepted)).toMatchObject({
      ok: true,
      value: {
        outboundChangeId: expect.any(String),
        proposalId,
        status: 'pending-publication',
      },
    });
    await expect(acceptProposal(atlas, proposalId)).resolves.toMatchObject({
      ok: false,
      failure: { errorType: 'change_proposal_not_found' },
    });
  });

  it('reviews a follow-up from the PR head and publishes it to the same PR', async () => {
    const publish = vi.fn(() => Effect.succeed({
      provider: 'github' as const,
      mode: 'pull-request' as const,
      providerRevision: 'commit-sha',
      externalRef: {
        kind: 'pull-request' as const,
        id: '42',
        url: 'https://github.com/javifernandes/atlas/pull/42',
      },
      metadata: { branchName: 'atlas/change-12345678', readyForReview: true },
    }));
    const readOpenPullRequest = vi.fn(() => Effect.succeed({ head: 'current-pr-head', content: 'Current PR file' }));
    const atlas = applicationWith({
      start: vi.fn(async () => ({
        ref: { runtime: 'fixture-agent', runId: 'session-1', turnId: 'turn-1' },
        events: [],
        outcome: {
          status: 'completed' as const,
          output: '<atlas-proposal>{"summary":"Clarify durability.","proposedContent":"Revised source"}</atlas-proposal>',
        },
      })),
    }, undefined, () => true, { publish, readOpenPullRequest });

    await invoke(atlas);
    const terminal = await waitForTerminalRun(atlas);
    const completed = await atlas.getItemChangeProposalTaskRun(terminal.runId);
    const proposalId = (completed?.result as { proposalId: string }).proposalId;
    const accepted = await acceptProposal(atlas, proposalId);
    const outboundChangeId = accepted.ok
      ? (accepted.value as { outboundChangeId: string }).outboundChangeId
      : '';

    await expect(publishOutboundChange(atlas, outboundChangeId)).resolves.toMatchObject({
      ok: true,
      value: {
        outboundChangeId,
        deliveryId: expect.any(String),
        status: 'published',
        pullRequestUrl: 'https://github.com/javifernandes/atlas/pull/42',
      },
    });
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({
      baseProviderRevision: 'test-revision',
      content: 'Revised source',
      repository: 'javifernandes/atlas',
      sourcePath: 'atlas/items/agent-run.md',
    }));
    const { application } = atlas;
    const Proposal = application.graph.entities.AtlasItemChangeProposal;
    const [original] = await application.graph.read(query(Proposal));
    const requested = await withInvocationContext(
      { principal: { issuer: 'atlas', kind: 'user', subject: 'user-1' } } as never,
      () => application.invokeOperation(Proposal.domain.requestRevision, {
        proposal: atlasItemChangeProposalRef(proposalId),
        expectedRevisionId: original!.currentRevisionId,
        publishedChangeId: outboundChangeId,
        feedback: 'Follow up on the published draft.',
      }),
    );
    expect(requested).toMatchObject({ ok: true, value: { status: 'queued' } });
    let followupId = '';
    await vi.waitFor(async () => {
      const records = await application.graph.read(query(Proposal));
      const followup = records.find(record => record.followupOfChangeId === outboundChangeId);
      expect(followup).toMatchObject({ status: 'ready', baseContent: 'Current PR file' });
      expect(records.find(record => record.id === proposalId)?.status).toBe('accepted');
      followupId = followup!.id;
    });
    expect(publish).toHaveBeenCalledTimes(1);
    const followupAccepted = await acceptProposal(atlas, followupId);
    expect(followupAccepted).toMatchObject({ ok: true });
    if (!followupAccepted.ok) throw new Error('Expected accepted follow-up');
    const newChangeId = (followupAccepted.value as { outboundChangeId: string }).outboundChangeId;
    expect(await publishOutboundChange(atlas, newChangeId)).toMatchObject({ ok: true });
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({
      baseProviderRevision: 'current-pr-head',
      branchName: 'atlas/change-12345678',
      existingPullRequestNumber: 42,
    }));
  });

  it('fails without calling a provider when the runtime is unavailable', async () => {
    const atlas = applicationWith();
    await expect(invoke(atlas)).resolves.toMatchObject({ ok: true, value: { status: 'queued' } });
    await expect(waitForTerminalRun(atlas)).resolves.toMatchObject({
      status: 'failed',
      error: { message: expect.stringContaining('No agent runtime is configured') },
    });
  });

  it('rejects a Workspace outside agent admission before calling the provider', async () => {
    const start = vi.fn();
    const atlas = applicationWith({ start }, undefined, () => false);

    await expect(invoke(atlas)).resolves.toMatchObject({ ok: true, value: { status: 'queued' } });
    await expect(waitForTerminalRun(atlas)).resolves.toMatchObject({
      status: 'failed',
      error: { message: expect.stringContaining('not enabled for this Workspace') },
    });
    expect(start).not.toHaveBeenCalled();
  });

  it('resolves a federated Item from the authorized Workspace projection', async () => {
    const federatedItemId = 'atlas:federated/agent-run';
    const start = vi.fn(async () => ({
      ref: { runtime: 'fixture-agent', runId: 'session-federated', turnId: 'turn-1' },
      events: [],
      outcome: {
        status: 'completed' as const,
        output: '<atlas-proposal>{"summary":"Clarified.","proposedContent":"Federated revised source"}</atlas-proposal>',
      },
    }));
    const resolveItem = vi.fn(() => Effect.succeed({
      id: federatedItemId,
      title: 'Federated Agent Run',
      kind: 'concept',
      sourceId: 'atlas',
      sourcePath: 'atlas/items/federated-agent-run.md',
      baseRevision: 'federated-revision',
      content: 'Federated source',
    }));
    const atlas = applicationWith({ start }, { resolveItem });

    await invoke(atlas, federatedItemId);
    const terminal = await waitForTerminalRun(atlas, federatedItemId);

    expect(resolveItem).toHaveBeenCalledWith(workspaceId, federatedItemId);
    expect(start).toHaveBeenCalled();
    expect(terminal.status, JSON.stringify(terminal)).toBe('completed');
    expect(start).toHaveBeenCalledWith(expect.objectContaining({
      task: expect.stringContaining('Federated source'),
    }));
    const completed = await atlas.getItemChangeProposalTaskRun(terminal.runId);
    const proposalId = (completed?.result as { proposalId: string }).proposalId;
    await expect(acceptProposal(atlas, proposalId)).resolves.toMatchObject({
      ok: true,
      value: { status: 'pending-publication' },
    });
  });
});
