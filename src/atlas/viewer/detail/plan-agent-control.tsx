'use client';

import { useDurableOperation, useGraphQuery } from '@ontahi/react/graph';
import { Bot, LoaderCircle, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';
import { itemChangeProposalsQuery } from '@/atlas/workspace/workspace-client-query';
import { ContentChangeDiff } from './content-change-diff';

const runStatus = (run: {
  isCancelled: boolean;
  isCompleted: boolean;
  isFailed: boolean;
  isQueued: boolean;
  isRunning: boolean;
  isWaiting: boolean;
}) => {
  if (run.isQueued) return 'Queued';
  if (run.isRunning) return 'Working';
  if (run.isWaiting) return 'Waiting for input';
  if (run.isCompleted) return 'Completed';
  if (run.isFailed) return 'Failed';
  if (run.isCancelled) return 'Cancelled';
  return null;
};

export const ItemChangeProposalControl = ({
  itemId,
  onReviewProposal,
  workspaceId,
}: {
  itemId: string;
  onReviewProposal?: () => void;
  workspaceId: string;
}) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.proposeItemChange);
  const proposals = useGraphQuery(itemChangeProposalsQuery(itemId));
  const readyProposal = proposals.data?.[0];
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('Improve this Item while preserving its intent and structure.');
  const [selection, setSelection] = useState('');
  const [error, setError] = useState<string | null>(null);
  const status = runStatus(run);
  const isActive = run.isPending || run.isQueued || run.isRunning || run.isWaiting;
  const buttonLabel = readyProposal || (run.isCompleted && run.finalValue?.proposedContent)
    ? 'Review proposal'
    : run.isFailed
      ? 'Proposal failed'
      : run.isCancelled
        ? 'Proposal cancelled'
        : isActive
          ? run.isWaiting ? 'Agent waiting' : 'Agent working'
          : 'Propose change';

  useEffect(() => {
    if (run.runError?.message) setError(run.runError.message);
  }, [run.runError?.message]);

  useEffect(() => {
    if (run.isCompleted || run.isFailed) setOpen(true);
  }, [run.isCompleted, run.isFailed]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const boundedInstruction = instruction.trim();
    if (!boundedInstruction || isActive) return;
    setError(null);
    void run.executeAsync({
      workspace: atlasWorkspaceRef(workspaceId),
      itemId,
      instruction: boundedInstruction,
      selection: selection.trim() || null,
    }).then(result => {
      if (!result.ok) setError(result.message);
      else setOpen(false);
    });
  };

  return (
    <div className='relative ml-auto flex shrink-0 items-center gap-2'>
      <div className='group relative'>
        <button
          aria-live='polite'
          className='inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted'
          onClick={() => {
            if (readyProposal && onReviewProposal) onReviewProposal();
            else setOpen(current => !current);
          }}
          type='button'
        >
          <span className='relative grid size-4 place-items-center'>
            <Bot className='size-3.5' />
            {isActive ? (
              <span className='absolute -right-1 -top-1 size-2 rounded-full bg-emerald-400'>
                <span className='absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60' />
              </span>
            ) : readyProposal ? <span className='absolute -right-1 -top-1 size-2 rounded-full bg-amber-400' /> : null}
          </span>
          {buttonLabel}
        </button>
        {isActive ? (
          <div className='pointer-events-none absolute right-0 top-[calc(100%+0.5rem)] z-[170] hidden w-72 rounded-lg border border-border bg-popover p-3 text-left shadow-xl group-hover:block'>
            <p className='flex items-center gap-2 text-xs font-medium text-foreground'>
              <LoaderCircle className='size-3 animate-spin' /> Preparing a reviewable proposal
            </p>
            <p className='mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground'>{instruction}</p>
          </div>
        ) : null}
      </div>
      {open ? (
        <form
          aria-label='Propose Item change'
          className='fixed bottom-8 right-8 top-24 z-[160] grid w-[min(52rem,calc(100vw-4rem))] content-start gap-3 overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-2xl'
          onSubmit={submit}
        >
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h3 className='font-medium'>{run.isCompleted ? 'Review proposal' : 'Propose change'}</h3>
              <p className='text-xs text-muted-foreground'>The agent can suggest a revision, but cannot apply it.</p>
            </div>
            <button aria-label='Close agent task' className='rounded p-1 text-muted-foreground hover:bg-muted' onClick={() => setOpen(false)} type='button'>
              <X className='size-4' />
            </button>
          </div>
          {status && !run.isCompleted ? (
            <p className='flex items-center gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm' role='status'>
              {isActive ? <LoaderCircle className='size-4 animate-spin' /> : null}
              {status}
            </p>
          ) : null}
          {!run.finalValue?.proposedContent ? (
            <>
              <textarea
                aria-label='Selected text'
                className='min-h-16 resize-y rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary'
                maxLength={4000}
                onChange={event => setSelection(event.target.value)}
                placeholder='Optional: paste the passage you want to revise'
                value={selection}
              />
              <textarea
                aria-label='Change instruction'
                className='min-h-28 resize-y rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary'
                maxLength={4000}
                onChange={event => setInstruction(event.target.value)}
                value={instruction}
              />
            </>
          ) : null}
          {error ? <p className='text-sm text-destructive'>{error}</p> : null}
          {run.finalValue?.proposedContent ? (
            <div className='grid gap-3'>
              <p className='text-sm font-medium'>{run.finalValue.summary}</p>
              <ContentChangeDiff before={run.finalValue.baseContent} after={run.finalValue.proposedContent} />
              <p className='text-xs text-muted-foreground'>Review only — applying proposals will arrive with Changesets.</p>
            </div>
          ) : null}
          {!run.finalValue?.proposedContent ? (
            <button className='justify-self-end rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50' disabled={!instruction.trim() || isActive} type='submit'>
              {isActive ? status ?? 'Starting…' : 'Generate proposal'}
            </button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
};
