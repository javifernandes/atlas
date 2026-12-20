'use client';

import { useDurableOperation, useGraphQuery } from '@ontahi/react/graph';
import { Bot, Lightbulb, LoaderCircle, Sparkles, X } from 'lucide-react';
import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type RefObject,
} from 'react';

import { AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';
import { itemChangeProposalsQuery } from '@/atlas/workspace/workspace-client-query';

type SelectionPrompt = {
  text: string;
  left: number;
  top: number;
};

type ProposalAnchor = {
  type: 'item' | 'block' | 'text_range';
  key: string | null;
  metadata: Record<string, unknown>;
};

const itemInstructionSuggestion = 'Improve this Item while preserving its intent and structure.';
const selectionInstructionSuggestion =
  'Suggest a clearer version of this passage while preserving its meaning.';

const selectionPromptPosition = (rect: DOMRect): Pick<SelectionPrompt, 'left' | 'top'> => ({
  left: Math.min(Math.max(rect.left + rect.width / 2, 72), globalThis.innerWidth - 72),
  top: Math.max(rect.top - 10, 56),
});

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
  selectionRootRef,
  workspaceId,
}: {
  itemId: string;
  onReviewProposal?: () => void;
  selectionRootRef?: RefObject<HTMLElement | null>;
  workspaceId: string;
}) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.proposeItemChange);
  const proposals = useGraphQuery(itemChangeProposalsQuery(itemId));
  const readyProposal = proposals.data?.[0];
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [selection, setSelection] = useState('');
  const [anchor, setAnchor] = useState<ProposalAnchor>({ type: 'item', key: null, metadata: {} });
  const [selectionPrompt, setSelectionPrompt] = useState<SelectionPrompt | null>(null);
  const [blockPrompt, setBlockPrompt] = useState<SelectionPrompt | null>(null);
  const [composerPosition, setComposerPosition] = useState<Pick<SelectionPrompt, 'left' | 'top'> | null>(null);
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
    if (run.isFailed) setOpen(true);
  }, [run.isFailed]);

  useEffect(() => {
    if (run.isCompleted && run.finalValue?.proposalId) void proposals.refetch();
  }, [proposals.refetch, run.finalValue?.proposalId, run.isCompleted]);

  useEffect(() => {
    const captureSelection = () => {
      const root = selectionRootRef?.current;
      const browserSelection = globalThis.getSelection?.();
      if (!root || !browserSelection || browserSelection.isCollapsed || browserSelection.rangeCount === 0) {
        setSelectionPrompt(null);
        return;
      }

      const anchor = browserSelection.anchorNode;
      const focus = browserSelection.focusNode;
      if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus)) {
        setSelectionPrompt(null);
        return;
      }

      const text = browserSelection.toString().trim();
      if (!text) {
        setSelectionPrompt(null);
        return;
      }

      const range = browserSelection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const block = range.commonAncestorContainer instanceof Element
        ? range.commonAncestorContainer.closest<HTMLElement>('[data-atlas-block-id]')
        : range.commonAncestorContainer.parentElement?.closest<HTMLElement>('[data-atlas-block-id]');
      setSelectionPrompt({ text: text.slice(0, 4000), ...selectionPromptPosition(rect) });
      setAnchor({
        type: 'text_range',
        key: block?.dataset.atlasBlockId ?? null,
        metadata: { exact: text.slice(0, 4000) },
      });
    };

    document.addEventListener('mouseup', captureSelection);
    document.addEventListener('keyup', captureSelection);
    return () => {
      document.removeEventListener('mouseup', captureSelection);
      document.removeEventListener('keyup', captureSelection);
    };
  }, [selectionRootRef]);

  useEffect(() => {
    const root = selectionRootRef?.current;
    if (!root) return;

    const markAnchors = () => {
      root.querySelectorAll<HTMLElement>('[data-atlas-block-id]').forEach(element => {
        delete element.dataset.agentProposals;
      });
      const counts = new Map<string, number>();
      for (const proposal of proposals.data ?? []) {
        if (proposal.anchorKey) counts.set(proposal.anchorKey, (counts.get(proposal.anchorKey) ?? 0) + 1);
      }
      for (const [key, count] of counts) {
        const element = [...root.querySelectorAll<HTMLElement>('[data-atlas-block-id]')]
          .find(candidate => candidate.dataset.atlasBlockId === key);
        if (element) element.dataset.agentProposals = String(count);
      }
    };

    const showBlockPrompt = (event: MouseEvent) => {
      if (globalThis.getSelection?.()?.toString().trim()) return;
      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-atlas-block-id]')
        : null;
      if (!target || !root.contains(target)) {
        setBlockPrompt(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      setBlockPrompt({
        text: target.dataset.atlasBlockId ?? '',
        left: Math.min(rect.right - 12, globalThis.innerWidth - 40),
        top: Math.max(rect.top + 18, 56),
      });
    };
    const clearBlockPrompt = (event: MouseEvent) => {
      if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
      setBlockPrompt(null);
    };

    markAnchors();
    root.addEventListener('mousemove', showBlockPrompt);
    root.addEventListener('mouseout', clearBlockPrompt);
    return () => {
      root.removeEventListener('mousemove', showBlockPrompt);
      root.removeEventListener('mouseout', clearBlockPrompt);
    };
  }, [proposals.data, selectionRootRef]);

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
      anchorType: anchor.type,
      anchorKey: anchor.key,
      anchorMetadataJson: JSON.stringify(anchor.metadata),
    }).then(result => {
      if (!result.ok) setError(result.message);
      else setOpen(false);
    });
  };

  const openComposerForSelection = () => {
    if (!selectionPrompt) return;
    setSelection(selectionPrompt.text);
    setInstruction('');
    setComposerPosition({ left: selectionPrompt.left, top: selectionPrompt.top });
    setSelectionPrompt(null);
    setOpen(true);
  };

  const openComposerForBlock = () => {
    if (!blockPrompt) return;
    setSelection('');
    setInstruction('');
    setAnchor({ type: 'block', key: blockPrompt.text, metadata: {} });
    setComposerPosition({ left: blockPrompt.left, top: blockPrompt.top });
    setBlockPrompt(null);
    setOpen(true);
  };

  const composerStyle: CSSProperties | undefined = composerPosition ? {
    left: composerPosition.left,
    top: composerPosition.top,
    transform: 'translate(-50%, 0.75rem)',
  } : undefined;
  const instructionSuggestion = selection
    ? selectionInstructionSuggestion
    : itemInstructionSuggestion;

  return (
    <div className='relative ml-auto flex shrink-0 items-center gap-2'>
      {selectionPrompt ? (
        <button
          aria-label='Suggest a change to selected text'
          className='fixed z-[175] inline-flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full border border-amber-300/30 bg-popover px-3 py-1.5 text-xs font-medium text-foreground shadow-xl backdrop-blur transition-transform hover:scale-[1.03]'
          onClick={openComposerForSelection}
          onMouseDown={event => event.preventDefault()}
          style={{ left: selectionPrompt.left, top: selectionPrompt.top }}
          type='button'
        >
          <Sparkles className='size-3.5 text-amber-300' /> Suggest
        </button>
      ) : null}
      {blockPrompt && !selectionPrompt ? (
        <button
          aria-label='Suggest a change to this block'
          className='fixed z-[174] grid size-7 -translate-x-full place-items-center rounded-full border border-amber-300/25 bg-popover text-amber-200 shadow-lg opacity-75 transition hover:scale-105 hover:opacity-100'
          onClick={openComposerForBlock}
          onMouseDown={event => event.preventDefault()}
          style={{ left: blockPrompt.left, top: blockPrompt.top }}
          title='Suggest a change to this block'
          type='button'
        >
          <Bot className='size-3.5' />
        </button>
      ) : null}
      <div className='group relative'>
        <button
          aria-label={buttonLabel}
          aria-live='polite'
          className='relative grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-amber-500/10 hover:text-amber-200'
          onClick={() => {
            if ((readyProposal || (run.isCompleted && run.finalValue?.proposalId)) && onReviewProposal) {
              void proposals.refetch().then(() => onReviewProposal());
            }
            else {
              setAnchor({ type: 'item', key: null, metadata: {} });
              setSelection('');
              setComposerPosition(null);
              setOpen(current => !current);
            }
          }}
          title={buttonLabel}
          type='button'
        >
          <span className='relative grid size-5 place-items-center'>
            <Lightbulb className='size-[1.05rem]' strokeWidth={1.7} />
            <Bot className='absolute -bottom-1 -right-1 size-2.5 rounded-full bg-background' strokeWidth={2} />
            {isActive ? (
              <span className='absolute -right-1 -top-1 size-2 rounded-full bg-emerald-400'>
                <span className='absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-60' />
              </span>
            ) : readyProposal ? <span className='absolute -right-1 -top-1 size-2 rounded-full bg-amber-400' /> : null}
            {(proposals.data?.length ?? 0) > 0 ? (
              <span className='absolute -right-2 -top-2 grid min-w-4 place-items-center rounded-full bg-amber-400 px-1 text-[9px] font-semibold leading-4 text-black'>
                {proposals.data?.length}
              </span>
            ) : null}
          </span>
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
          className={composerPosition
            ? 'fixed z-[180] grid w-[min(24rem,calc(100vw-2rem))] content-start gap-3 rounded-2xl border border-border/80 bg-popover/95 p-4 shadow-2xl backdrop-blur'
            : 'absolute right-0 top-[calc(100%+0.65rem)] z-[180] grid w-[min(24rem,calc(100vw-2rem))] content-start gap-3 rounded-2xl border border-border/80 bg-popover/95 p-4 shadow-2xl backdrop-blur'}
          onSubmit={submit}
          style={composerStyle}
        >
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h3 className='flex items-center gap-2 text-sm font-medium'><Sparkles className='size-3.5 text-amber-300' /> Suggest a change</h3>
              <p className='mt-0.5 text-xs text-muted-foreground'>Reviewable only — source stays untouched.</p>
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
          {selection ? (
            <div className='relative rounded-lg bg-amber-500/[0.07] px-3 py-2 pr-8 text-xs leading-5 text-muted-foreground'>
              <p className='line-clamp-3'>“{selection}”</p>
              <button aria-label='Clear selected text' className='absolute right-2 top-2 text-muted-foreground/60 hover:text-foreground' onClick={() => setSelection('')} type='button'><X className='size-3.5' /></button>
            </div>
          ) : null}
          <textarea
            aria-label='Change instruction'
            autoFocus
            className='min-h-24 resize-y border-0 bg-transparent px-1 py-1 text-sm leading-6 outline-none placeholder:text-muted-foreground/55'
            maxLength={4000}
            onChange={event => setInstruction(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Tab' || instruction) return;
              event.preventDefault();
              setInstruction(instructionSuggestion);
            }}
            placeholder={instructionSuggestion}
            value={instruction}
          />
          {error ? <p className='text-sm text-destructive'>{error}</p> : null}
          <button className='justify-self-end rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background disabled:opacity-50' disabled={!instruction.trim() || isActive} type='submit'>
            {isActive ? status ?? 'Starting…' : 'Suggest'}
          </button>
        </form>
      ) : null}
    </div>
  );
};
