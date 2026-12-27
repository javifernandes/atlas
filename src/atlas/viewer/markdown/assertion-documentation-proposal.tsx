'use client';

import { useDurableOperation } from '@ontahi/react/graph';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import type { PendingAssertion, SemanticDecision } from '@/atlas/model/semantic-assertion';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';
import { notifyAtlasAgentWorkChanged, openAtlasProposalReview, reportAtlasLocalAgentRun } from '../agent-work-events';

export const AssertionDocumentationProposal = ({ assertion, decision, itemId, workspaceId }: {
  assertion: PendingAssertion;
  decision: SemanticDecision;
  itemId: string;
  workspaceId: string;
}) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.proposeItemChange);
  const activityId = useId();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = starting || run.isPending || run.isQueued || run.isRunning || run.isWaiting;
  const proposalId = run.isCompleted ? run.finalValue?.proposalId : null;

  useEffect(() => {
    if (!busy) return;
    const activity = { id: activityId, workspaceId, itemId, label: 'Preparing documentation proposal…' };
    reportAtlasLocalAgentRun(activity, true);
    return () => reportAtlasLocalAgentRun(activity, false);
  }, [activityId, busy, itemId, workspaceId]);

  useEffect(() => {
    if (!proposalId) return;
    notifyAtlasAgentWorkChanged();
    openAtlasProposalReview({ workspaceId, itemId, proposalId });
  }, [workspaceId, itemId, proposalId]);

  const propose = async () => {
    if (busy) return;
    setStarting(true);
    setError(null);
    try {
      const result = await run.executeAsync({
        workspace: atlasWorkspaceRef(workspaceId),
        itemId,
        instruction: [
          'Propose a narrow documentation update reflecting the saved semantic decision below.',
          'Keep the assertion block and evidence link intact so Atlas can still display the decision. Preserve unrelated content.',
          'Use the outcome to distinguish Wollok language guarantees from behavior observed only in Wollok TS.',
          JSON.stringify({ outcome: decision.outcome, rationale: decision.rationale, ...assertion }),
        ].join('\n'),
        selection: null,
        anchorType: 'item',
        anchorKey: null,
        anchorMetadataJson: '{}',
      });
      if (!result.ok) setError(result.message);
    } catch {
      setError('Could not start the documentation proposal.');
    } finally {
      setStarting(false);
    }
  };

  const failure = error ?? run.runError?.message ??
    (run.isCompleted && !proposalId ? 'The agent did not produce a documentation proposal.' : null);

  return (
    <div className='space-y-1 pt-2'>
      <button
        className='inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60'
        disabled={busy}
        aria-label={busy ? 'Preparing documentation proposal' : proposalId ? 'Review documentation proposal' : 'Propose documentation update'}
        onClick={() => {
          if (proposalId) openAtlasProposalReview({ workspaceId, itemId, proposalId });
          else void propose();
        }}
        type='button'
      >
        {busy ? <LoaderCircle aria-hidden='true' className='size-4 motion-safe:animate-spin' /> : <Sparkles aria-hidden='true' className='size-4' />}
        <span role='status'>{busy ? 'Preparing documentation proposal…' : proposalId ? 'Review documentation proposal' : 'Propose documentation update'}</span>
      </button>
      {failure ? <p role='alert' className='text-sm text-destructive'>{failure}</p> : null}
    </div>
  );
};
