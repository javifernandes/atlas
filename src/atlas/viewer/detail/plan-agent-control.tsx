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

export const PlanAgentControl = ({ planId, workspaceId }: { planId: string; workspaceId: string }) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.startPlanAgent);
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState('Implement the next unchecked vertical in this Plan and report the concrete result.');
  const [error, setError] = useState<string | null>(null);
  const status = runStatus(run);

  useEffect(() => {
    if (run.runError?.message) setError(run.runError.message);
  }, [run.runError?.message]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const boundedTask = task.trim();
    if (!boundedTask || run.isPending) return;
    setError(null);
    void run.executeAsync({
      workspace: atlasWorkspaceRef(workspaceId),
      planId,
      task: boundedTask,
    }).then(result => {
      if (!result.ok) setError(result.message);
    });
  };

  return (
    <div className='relative ml-auto flex shrink-0 items-center gap-2'>
      {status ? (
        <span aria-live='polite' className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          {(run.isQueued || run.isRunning || run.isWaiting) ? <LoaderCircle className='size-3 animate-spin' /> : null}
          {status}
        </span>
      ) : null}
      <button
        className='inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50'
        disabled={run.isPending}
        onClick={() => setOpen(current => !current)}
        type='button'
      >
        <Bot className='size-3.5' />
        Implement with agent
      </button>
      {open ? (
        <form
          aria-label='Implement Plan with agent'
          className='fixed right-5 top-20 z-[160] grid w-[min(28rem,calc(100vw-2.5rem))] gap-3 rounded-xl border border-border bg-background p-4 shadow-2xl'
          onSubmit={submit}
        >
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h3 className='font-medium'>Implement with agent</h3>
              <p className='text-xs text-muted-foreground'>The Plan is supplied as bounded context.</p>
            </div>
            <button aria-label='Close agent task' className='rounded p-1 text-muted-foreground hover:bg-muted' onClick={() => setOpen(false)} type='button'>
              <X className='size-4' />
            </button>
          </div>
          <textarea
            aria-label='Agent task'
            className='min-h-28 resize-y rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary'
            maxLength={4000}
            onChange={event => setTask(event.target.value)}
            value={task}
          />
          {error ? <p className='text-sm text-destructive'>{error}</p> : null}
          {run.finalValue?.output ? (
            <div className='max-h-40 overflow-auto rounded-md bg-muted/35 p-3 text-xs leading-5'>
              {run.finalValue.output}
            </div>
          ) : null}
          <button className='justify-self-end rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50' disabled={!task.trim() || run.isPending} type='submit'>
            {run.isPending ? 'Starting…' : 'Start Agent Run'}
          </button>
        </form>
      ) : null}
    </div>
  );
};
