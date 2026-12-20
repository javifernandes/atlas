'use client';

import { useDurableOperation } from '@ontahi/react/graph';
import { Bot, LoaderCircle, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import { AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';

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

export const ItemChangeProposalControl = ({ itemId, workspaceId }: { itemId: string; workspaceId: string }) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.proposeItemChange);
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('Improve this Item while preserving its intent and structure.');
  const [selection, setSelection] = useState('');
  const [error, setError] = useState<string | null>(null);
  const status = runStatus(run);
  const isActive = run.isPending || run.isQueued || run.isRunning || run.isWaiting;
  const buttonLabel = run.isCompleted && run.finalValue?.proposedContent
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
      <button
        aria-live='polite'
        className='inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted'
        onClick={() => setOpen(current => !current)}
        type='button'
      >
        {isActive ? <LoaderCircle className='size-3.5 animate-spin' /> : <Bot className='size-3.5' />}
        {buttonLabel}
      </button>
      {open ? (
        <form
          aria-label='Propose Item change'
          className='fixed bottom-5 right-5 top-20 z-[160] grid w-[min(72rem,calc(100vw-2.5rem))] content-start gap-3 overflow-y-auto rounded-xl border border-border bg-background p-4 shadow-2xl'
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
              <div className='grid gap-2 md:grid-cols-2'>
                <section className='rounded-md border border-border p-3'>
                  <h4 className='mb-2 text-xs font-medium text-muted-foreground'>Current</h4>
                  <pre className='whitespace-pre-wrap text-xs leading-5'>{run.finalValue.baseContent}</pre>
                </section>
                <section className='rounded-md border border-primary/35 bg-primary/5 p-3'>
                  <h4 className='mb-2 text-xs font-medium text-muted-foreground'>Proposed</h4>
                  <pre className='whitespace-pre-wrap text-xs leading-5'>{run.finalValue.proposedContent}</pre>
                </section>
              </div>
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
