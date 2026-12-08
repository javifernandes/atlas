import { GitFork, Loader2, Search, X } from 'lucide-react';

import type { AtlasExecutionStreamProjection } from '../../model/execution-stream';
import type { PlanWorkstreamNode } from '../../model/snapshot';
import { PlanTitle } from '../plan-title';

export const SessionForkDialog = ({
  currentStream,
  forking,
  forkPlanIds,
  forkTitle,
  setForkTitle,
  forkPlanFilter,
  setForkPlanFilter,
  filteredForkTreeRows,
  toggleForkPlan,
  forkError,
  createFork,
  onCancel,
}: {
  currentStream: AtlasExecutionStreamProjection;
  forking: boolean;
  forkPlanIds: ReadonlySet<string>;
  forkTitle: string;
  setForkTitle: (title: string) => void;
  forkPlanFilter: string;
  setForkPlanFilter: (filter: string) => void;
  filteredForkTreeRows: ReadonlyArray<{ depth: number; node: PlanWorkstreamNode }>;
  toggleForkPlan: (planId: string) => void;
  forkError: string | null;
  createFork: () => Promise<void>;
  onCancel: () => void;
}) => (
  <div
    className='fixed inset-0 z-[90] grid place-items-center bg-background/75 px-4 backdrop-blur-sm'
    onMouseDown={event => {
      if (event.target === event.currentTarget && !forking) {
        onCancel();
      }
    }}
  >
    <section
      role='dialog'
      aria-modal='true'
      aria-labelledby='fork-execution-stream-title'
      className='flex max-h-[min(760px,calc(100vh-2rem))] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl'
    >
      <div className='flex items-start justify-between gap-3 border-b border-border p-5'>
        <div>
          <h2 id='fork-execution-stream-title' className='text-lg font-semibold'>
            Fork “{currentStream.title}”
          </h2>
          <p className='mt-2 text-sm leading-6 text-muted-foreground'>
            Review {forkPlanIds.size} selected Plan
            {forkPlanIds.size === 1 ? '' : 's'} for the new Session. Existing PR history
            stays here.
          </p>
        </div>
        <button
          type='button'
          aria-label='Cancel fork'
          className='grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground'
          disabled={forking}
          onClick={onCancel}
        >
          <X aria-hidden='true' className='size-4' />
        </button>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto p-5'>
        <label className='grid gap-1.5 text-sm font-medium'>
          Session name
          <input
            className='h-10 rounded-lg border border-border bg-background px-3 font-normal outline-none focus:border-sky-500'
            value={forkTitle}
            onChange={event => setForkTitle(event.target.value)}
          />
        </label>
        <label className='mt-4 grid gap-1.5 text-sm font-medium'>
          Filter Plans
          <span className='relative'>
            <Search
              aria-hidden='true'
              className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <input
              type='search'
              className='h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 font-normal outline-none focus:border-sky-500'
              placeholder='Search by title, source, or status'
              value={forkPlanFilter}
              onChange={event => setForkPlanFilter(event.target.value)}
            />
          </span>
        </label>
        <fieldset className='mt-5'>
          <legend className='text-sm font-medium'>
            Plans to continue · {forkPlanIds.size} selected
          </legend>
          <div className='mt-2 grid gap-1 rounded-lg border border-border p-2'>
            {filteredForkTreeRows.length > 0 ? (
              filteredForkTreeRows.map(({ depth, node }) => (
                <label
                  key={node.id}
                  className='flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-muted/55'
                  style={{ paddingLeft: `${8 + Math.min(depth, 6) * 18}px` }}
                >
                  <input
                    type='checkbox'
                    checked={forkPlanIds.has(node.id)}
                    onChange={() => toggleForkPlan(node.id)}
                  />
                  <PlanTitle
                    className='min-w-0 flex-1 text-sm'
                    node={node}
                    titleClassName='truncate'
                  />
                  <span className='text-[11px] text-muted-foreground'>
                    {node.statusGroup}
                  </span>
                </label>
              ))
            ) : (
              <p className='px-2 py-4 text-center text-sm text-muted-foreground'>
                No Plans match “{forkPlanFilter.trim()}”.
              </p>
            )}
          </div>
        </fieldset>

        {forkError ? (
          <p className='mt-3 text-sm text-destructive' role='alert'>
            {forkError}
          </p>
        ) : null}
      </div>

      <div className='flex justify-end gap-2 border-t border-border p-4'>
        <button
          type='button'
          className='rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted'
          disabled={forking}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type='button'
          className='inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60'
          disabled={forking || forkPlanIds.size === 0 || forkTitle.trim().length === 0}
          onClick={createFork}
        >
          {forking ? (
            <Loader2 aria-hidden='true' className='size-4 animate-spin' />
          ) : (
            <GitFork aria-hidden='true' className='size-4' />
          )}
          Create Session
        </button>
      </div>
    </section>
  </div>
);

export const SessionCloseDialog = ({
  currentStream,
  closing,
  closeError,
  closeCurrentStream,
  onCancel,
}: {
  currentStream: AtlasExecutionStreamProjection;
  closing: boolean;
  closeError: string | null;
  closeCurrentStream: () => Promise<void>;
  onCancel: () => void;
}) => (
  <div
    className='fixed inset-0 z-[90] grid place-items-center bg-background/75 px-4 backdrop-blur-sm'
    onMouseDown={event => {
      if (event.target === event.currentTarget && !closing) {
        onCancel();
      }
    }}
  >
    <section
      role='dialog'
      aria-modal='true'
      aria-labelledby='close-execution-stream-title'
      className='w-full max-w-md rounded-xl border border-border bg-background p-5 shadow-2xl'
    >
      <div className='flex items-start justify-between gap-3'>
        <div>
          <h2 id='close-execution-stream-title' className='text-lg font-semibold'>
            Close “{currentStream.title}”?
          </h2>
          <p className='mt-2 text-sm leading-6 text-muted-foreground'>
            {currentStream.mode === 'implicit'
              ? 'Plans keep their current status. The next attributable untagged merge starts a new implicit Session automatically.'
              : 'Plans keep their current status. Future PRs naming this Session no longer route to another Session automatically.'}
          </p>
        </div>
        <button
          type='button'
          aria-label='Cancel close'
          className='grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground'
          disabled={closing}
          onClick={onCancel}
        >
          <X aria-hidden='true' className='size-4' />
        </button>
      </div>

      {closeError ? (
        <p className='mt-3 text-sm text-destructive' role='alert'>
          {closeError}
        </p>
      ) : null}

      <div className='mt-5 flex justify-end gap-2'>
        <button
          type='button'
          className='rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted'
          disabled={closing}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type='button'
          className='inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60'
          disabled={closing}
          onClick={closeCurrentStream}
        >
          {closing ? <Loader2 aria-hidden='true' className='size-4 animate-spin' /> : null}
          Close stream
        </button>
      </div>
    </section>
  </div>
);
