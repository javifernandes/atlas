'use client';

import { useDurableOperation, useGraphQuery, useOperation } from '@ontahi/react/graph';
import { Bot, ExternalLink, GitPullRequest, Lightbulb, LoaderCircle, Maximize2, Sparkles, X } from 'lucide-react';
import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

import { AtlasItemChangeProposalClient, AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import { atlasItemChangeProposalRef } from '@/atlas/model/workspace-agent-run';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';
import { changeDeliveriesQuery, itemChangeProposalsQuery, outboundChangesQuery } from '@/atlas/workspace/workspace-client-query';
import { ContentChangeDiff } from './content-change-diff';
import { atlasProposalReviewEvent, notifyAtlasAgentWorkChanged } from '../agent-work-events';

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

const OverlayPortal = ({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) => {
  if (!enabled || typeof document === 'undefined') return children;
  return createPortal(children, document.body);
};

const itemInstructionSuggestion = 'Improve this Item while preserving its intent and structure.';
const selectionInstructionSuggestion =
  'Suggest a clearer version of this passage while preserving its meaning.';

const selectionPromptPosition = (rect: DOMRect): Pick<SelectionPrompt, 'left' | 'top'> => ({
  left: Math.min(Math.max(rect.left + rect.width / 2, 72), globalThis.innerWidth - 72),
  top: Math.max(rect.top - 10, 56),
});

const composerPromptPosition = ({
  left,
  top,
}: Pick<SelectionPrompt, 'left' | 'top'>): Pick<SelectionPrompt, 'left' | 'top'> => {
  const halfWidth = Math.min(192, Math.max(globalThis.innerWidth - 32, 0) / 2);
  return {
    left: Math.min(Math.max(left, halfWidth + 16), globalThis.innerWidth - halfWidth - 16),
    top: Math.min(Math.max(top, 16), Math.max(globalThis.innerHeight - 320, 16)),
  };
};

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
  onProposalResolved,
  onReviewProposal,
  renderProposalContent,
  selectionRootRef,
  workspaceId,
}: {
  itemId: string;
  onProposalResolved?: () => void;
  onReviewProposal?: () => void;
  renderProposalContent?: (content: string, comparison?: { content: string; side: 'added' | 'removed' }) => ReactNode;
  selectionRootRef?: RefObject<HTMLElement | null>;
  workspaceId: string;
}) => {
  const run = useDurableOperation(AtlasWorkspaceAgentClient.domain.proposeItemChange);
  const revisionRun = useDurableOperation(AtlasItemChangeProposalClient.domain.requestRevision);
  const [revisionFeedback, setRevisionFeedback] = useState('');
  const [requestingRevision, setRequestingRevision] = useState(false);
  const [publishedTargetId, setPublishedTargetId] = useState<string | null>(null);
  const isRevising = revisionRun.isPending || revisionRun.isQueued || revisionRun.isRunning || revisionRun.isWaiting;
  const acceptProposal = useOperation(AtlasWorkspaceAgentClient.domain.acceptItemChangeProposal);
  const discardProposal = useOperation(AtlasWorkspaceAgentClient.domain.discardItemChangeProposal);
  const publishOutboundChange = useOperation(AtlasWorkspaceAgentClient.domain.publishOutboundChange);
  const proposals = useGraphQuery(itemChangeProposalsQuery(itemId), {
    queryKey: ['AtlasItemChangeProposal', 'item-change-proposals', workspaceId, itemId],
  });
  const outboundChanges = useGraphQuery(outboundChangesQuery(itemId), {
    queryKey: ['AtlasOutboundChange', 'outbound-changes', workspaceId, itemId],
  });
  const deliveries = useGraphQuery(changeDeliveriesQuery(itemId), {
    queryKey: ['AtlasChangeDelivery', 'change-deliveries', workspaceId, itemId],
  });
  const visibleOutboundChanges = (outboundChanges.data ?? []).filter(change =>
    ['pending-publication', 'publishing', 'published', 'failed'].includes(change.status),
  );
  const readyProposal = proposals.data?.[0];
  const [open, setOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [publishingChangeId, setPublishingChangeId] = useState<string | null>(null);
  const [resolvingProposal, setResolvingProposal] = useState(false);
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState<'proposed' | 'compare' | 'raw'>('compare');
  const [instruction, setInstruction] = useState('');
  const [selection, setSelection] = useState('');
  const [anchor, setAnchor] = useState<ProposalAnchor>({ type: 'item', key: null, metadata: {} });
  const [selectionPrompt, setSelectionPrompt] = useState<SelectionPrompt | null>(null);
  const [blockPrompt, setBlockPrompt] = useState<SelectionPrompt | null>(null);
  const [composerPosition, setComposerPosition] = useState<Pick<SelectionPrompt, 'left' | 'top'> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const status = runStatus(run);
  useEffect(() => {
    const review = (event: Event) => {
      if (!(event instanceof CustomEvent) || !event.detail) return;
      const target = event.detail;
      if (target.workspaceId !== workspaceId || target.itemId !== itemId || typeof target.proposalId !== 'string') return;
      void proposals.refetch().then(result => {
        if (!result.data?.some(proposal => proposal.id === target.proposalId)) return;
        setError(null);
        setReviewMode('compare');
        setReviewProposalId(target.proposalId);
        setInboxOpen(false);
        setChangesOpen(false);
      });
    };
    globalThis.addEventListener(atlasProposalReviewEvent, review);
    return () => globalThis.removeEventListener(atlasProposalReviewEvent, review);
  }, [itemId, proposals.refetch, workspaceId]);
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
    if (run.isCompleted && run.finalValue?.proposalId) {
      void proposals.refetch();
      notifyAtlasAgentWorkChanged();
    }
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
      if (
        event.relatedTarget instanceof Element &&
        event.relatedTarget.closest('[data-atlas-block-prompt]')
      ) return;
      setBlockPrompt(null);
    };

    markAnchors();
    root.addEventListener('mousemove', showBlockPrompt);
    root.addEventListener('mouseout', clearBlockPrompt);
    return () => {
      root.querySelectorAll<HTMLElement>('[data-atlas-block-id]').forEach(element => {
        delete element.dataset.agentProposals;
      });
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
    setComposerPosition(composerPromptPosition(selectionPrompt));
    setSelectionPrompt(null);
    setOpen(true);
  };

  const openComposerForBlock = () => {
    if (!blockPrompt) return;
    setSelection('');
    setInstruction('');
    setAnchor({ type: 'block', key: blockPrompt.text, metadata: {} });
    setComposerPosition(composerPromptPosition(blockPrompt));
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
  const reviewProposal = (proposals.data ?? []).find(proposal => proposal.id === reviewProposalId);
  const [previousRevision, setPreviousRevision] = useState<{ id: string; content: string } | null>(null);
  const completedRevisionId = revisionRun.finalValue?.revisionId;
  const completedProposalId = revisionRun.finalValue?.proposalId;
  useEffect(() => {
    if (!completedRevisionId || !completedProposalId) return;
    void proposals.refetch().then(result => {
      if (result.data?.some(proposal => proposal.id === completedProposalId)) {
        setReviewMode('compare');
        setReviewProposalId(completedProposalId);
        setChangesOpen(false);
      }
    });
    notifyAtlasAgentWorkChanged();
    setRequestingRevision(false);
    setPublishedTargetId(null);
    setRevisionFeedback('');
  }, [completedProposalId, completedRevisionId, proposals.refetch]);

  const requestRevision = (event: FormEvent) => {
    event.preventDefault();
    const feedback = revisionFeedback.trim();
    const target = visibleOutboundChanges.find(change => change.id === publishedTargetId);
    const proposalId = target?.proposalId ?? reviewProposal?.id;
    const expectedRevisionId = target?.proposalRevisionId ?? reviewProposal?.currentRevisionId;
    if (!proposalId || !expectedRevisionId || !feedback || isRevising) return;
    setError(null);
    setPreviousRevision(reviewProposal ? { id: reviewProposal.id, content: reviewProposal.proposedContent } : null);
    void revisionRun.executeAsync({
      proposal: atlasItemChangeProposalRef(proposalId),
      expectedRevisionId,
      feedback,
      ...(target ? { publishedChangeId: target.id } : {}),
    }).then(result => {
      if (!result.ok) setError(result.message);
    }).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not request changes.'));
  };
  const resolveReviewProposal = (
    operation: typeof acceptProposal | typeof discardProposal,
  ) => {
    if (!reviewProposal || isRevising || resolvingProposal) return;
    const updatePullRequest = operation === acceptProposal && Boolean(reviewProposal.followupOfChangeId);
    setError(null);
    setResolvingProposal(true);
    void operation.executeAsync({
      workspace: atlasWorkspaceRef(workspaceId),
      proposalId: reviewProposal.id,
      expectedRevisionId: reviewProposal.currentRevisionId,
    }).then(result => {
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReviewProposalId(null);
      if (updatePullRequest && 'outboundChangeId' in result.value) {
        setChangesOpen(true);
        publishChange(String(result.value.outboundChangeId));
      }
      void proposals.refetch();
      void outboundChanges.refetch();
      void deliveries.refetch();
      notifyAtlasAgentWorkChanged();
      onProposalResolved?.();
    }).catch(cause => {
      setError(cause instanceof Error ? cause.message : 'The proposal could not be resolved.');
    }).finally(() => setResolvingProposal(false));
  };

  const publishChange = (outboundChangeId: string) => {
    setError(null);
    setPublishingChangeId(outboundChangeId);
    void publishOutboundChange.executeAsync({
      workspace: atlasWorkspaceRef(workspaceId),
      outboundChangeId,
    }).then(result => {
      if (!result.ok) setError(result.message);
      void outboundChanges.refetch();
      void deliveries.refetch();
      notifyAtlasAgentWorkChanged();
    }).catch(cause => {
      setError(cause instanceof Error ? cause.message : 'The accepted change could not be published.');
    }).finally(() => setPublishingChangeId(null));
  };

  return (
    <div className='relative ml-auto flex shrink-0 items-center gap-2'>
      {selectionPrompt ? (
        <OverlayPortal>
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
        </OverlayPortal>
      ) : null}
      {blockPrompt && !selectionPrompt ? (
        <OverlayPortal>
          <button
            aria-label='Suggest a change to this block'
            className='fixed z-[174] grid size-7 -translate-x-full place-items-center rounded-full border border-amber-300/25 bg-popover text-amber-200 shadow-lg opacity-75 transition hover:scale-105 hover:opacity-100'
            data-atlas-block-prompt=''
            onClick={openComposerForBlock}
            onMouseLeave={event => {
              const root = selectionRootRef?.current;
              if (root && event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
              setBlockPrompt(null);
            }}
            onMouseDown={event => event.preventDefault()}
            style={{ left: blockPrompt.left, top: blockPrompt.top }}
            title='Suggest a change to this block'
            type='button'
          >
            <Bot className='size-3.5' />
          </button>
        </OverlayPortal>
      ) : null}
      {visibleOutboundChanges.length > 0 ? (
        <div className='relative'>
          <button
            aria-label={`${visibleOutboundChanges.length} accepted ${visibleOutboundChanges.length === 1 ? 'change' : 'changes'}`}
            className='inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-400/25 bg-emerald-500/[0.07] px-2.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/15'
            onClick={() => {
              setChangesOpen(current => !current);
              setInboxOpen(false);
              setOpen(false);
            }}
            type='button'
          >
            <GitPullRequest className='size-3.5' />
            {visibleOutboundChanges.length} accepted
          </button>
          {changesOpen ? (
            <div className='absolute right-0 top-[calc(100%+0.65rem)] z-[180] w-[min(25rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border/80 bg-popover/95 shadow-2xl backdrop-blur'>
              <div className='flex items-center justify-between border-b border-border/60 px-4 py-3'>
                <div>
                  <h3 className='text-sm font-medium'>Accepted changes</h3>
                  <p className='text-xs text-muted-foreground'>Git publication history for this Item</p>
                </div>
                <button aria-label='Close accepted changes' className='rounded p-1 text-muted-foreground hover:bg-muted' onClick={() => setChangesOpen(false)} type='button'><X className='size-4' /></button>
              </div>
              {error ? <p className='border-b border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-300' role='alert'>{error}</p> : null}
              <div className='max-h-[24rem] space-y-2 overflow-y-auto p-2'>
                {visibleOutboundChanges.map(change => {
                  const publishing = publishingChangeId === change.id || change.status === 'publishing';
                  const delivery = deliveries.data?.find(candidate => candidate.outboundChangeId === change.id);
                  const externalUrl = delivery?.externalUrl ?? change.pullRequestUrl;
                  const externalId = delivery?.externalId ?? change.pullRequestNumber?.toString() ?? null;
                  const prMerged = delivery?.status === 'merged' || delivery?.status === 'applied';
                  const deliveryStatus = delivery?.status === 'merged' ? 'Merged'
                    : delivery?.status === 'applied' ? 'Applied' : delivery?.status;
                  return (
                    <div className='grid gap-2 rounded-xl border border-border/60 bg-background/40 p-3' key={change.id}>
                      <div className='flex items-start gap-2'>
                        <GitPullRequest className='mt-0.5 size-3.5 text-emerald-300' />
                        <div className='min-w-0 flex-1'>
                          <p className='truncate text-xs font-medium text-foreground'>{change.sourcePath}</p>
                          <p className='truncate text-[11px] text-muted-foreground'>
                            {delivery ? `${delivery.provider} ${delivery.mode.replace('-', ' ')} · ${deliveryStatus}` : `${change.repository} · ${publishing ? 'publishing' : change.status.replace('-', ' ')}`}
                          </p>
                        </div>
                      </div>
                      {delivery?.error || change.publicationError ? <p className='text-[11px] leading-4 text-rose-300'>{delivery?.error ?? change.publicationError}</p> : null}
                      {change.status === 'published' && externalUrl ? (
                        <div className='flex flex-wrap items-center gap-3'>
                          <a className='inline-flex w-fit items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200' href={externalUrl} rel='noreferrer' target='_blank'>Open PR{externalId ? ` #${externalId}` : ''} <ExternalLink className='size-3' /></a>
                          {!prMerged ? <button className='text-xs font-medium hover:underline disabled:opacity-50' disabled={isRevising} onClick={() => {
                            setError(null);
                            setPublishedTargetId(change.id);
                            setRevisionFeedback('');
                            setReviewProposalId(null);
                          }} type='button'>Request changes</button> : null}
                        </div>
                      ) : change.status === 'pending-publication' || change.status === 'failed' ? (
                        <button className='inline-flex w-fit items-center gap-1 rounded-md bg-emerald-300 px-2.5 py-1.5 text-xs font-medium text-black hover:bg-emerald-200 disabled:opacity-60' disabled={publishing} onClick={() => publishChange(change.id)} type='button'>
                          {publishing ? <LoaderCircle className='size-3 animate-spin' /> : <GitPullRequest className='size-3' />}
                          {change.status === 'failed' ? 'Retry publication' : change.pullRequestNumber ? `Update PR #${change.pullRequestNumber}` : 'Publish PR'}
                        </button>
                      ) : null}
                      {!prMerged && publishedTargetId === change.id ? (
                        <form className='grid gap-2' onSubmit={requestRevision}>
                          <textarea aria-label='Pull Request revision feedback' className='rounded border border-border bg-background p-2 text-xs' disabled={isRevising} maxLength={4000} onChange={event => setRevisionFeedback(event.target.value)} placeholder='What should change in this PR?' value={revisionFeedback} />
                          <button className='justify-self-end rounded bg-foreground px-2 py-1 text-xs text-background disabled:opacity-50' disabled={isRevising || !revisionFeedback.trim()} type='submit'>
                            {isRevising ? 'Preparing proposal…' : 'Send feedback'}
                          </button>
                          {revisionRun.isFailed && revisionRun.runError?.message ? <p className='text-xs text-destructive' role='alert'>{revisionRun.runError.message}</p> : null}
                        </form>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className='group relative'>
        <button
          aria-label={buttonLabel}
          aria-live='polite'
          className='relative grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-amber-500/10 hover:text-amber-200'
          onClick={() => {
            if (readyProposal) {
              setInboxOpen(current => !current);
              setOpen(false);
            }
            else if (run.isCompleted && run.finalValue?.proposalId) {
              void proposals.refetch().then(result => {
                const proposal = result.data?.[0];
                if (proposal) setInboxOpen(true);
                else onReviewProposal?.();
              });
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
              <span className='absolute -right-1 -top-1 size-2 animate-[pulse_1.35s_ease-in-out_infinite] rounded-full bg-emerald-400 shadow-[0_0_0.45rem_rgba(52,211,153,0.28)]' />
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
      {inboxOpen && readyProposal ? (
        <div className='absolute right-0 top-[calc(100%+0.65rem)] z-[180] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border/80 bg-popover/95 shadow-2xl backdrop-blur'>
          <div className='flex items-center justify-between border-b border-border/60 px-4 py-3'>
            <div>
              <h3 className='text-sm font-medium'>Agent proposals</h3>
              <p className='text-xs text-muted-foreground'>{proposals.data?.length} ready to review</p>
            </div>
            <button aria-label='Close proposal inbox' className='rounded p-1 text-muted-foreground hover:bg-muted' onClick={() => setInboxOpen(false)} type='button'><X className='size-4' /></button>
          </div>
          <div className='max-h-[22rem] overflow-y-auto p-2'>
            {(proposals.data ?? []).map((proposal, index) => (
              <button
                className='group/proposal grid w-full gap-1 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted/60'
                key={proposal.id}
                onClick={() => {
                  setReviewProposalId(proposal.id);
                  setPreviousRevision(null);
                  setRequestingRevision(false);
                  setPublishedTargetId(null);
                  setRevisionFeedback('');
                  setReviewMode('compare');
                  setInboxOpen(false);
                }}
                type='button'
              >
                <span className='flex items-center gap-2 text-xs font-medium text-foreground'>
                  <Bot className='size-3.5 text-amber-300' />
                  {proposal.anchorType === 'item' ? 'Whole Item' : proposal.anchorType === 'block' ? 'Block' : 'Text selection'}
                  <span className='ml-auto font-mono text-[9px] text-muted-foreground'>{index + 1}</span>
                </span>
                <span className='line-clamp-2 text-xs leading-5 text-muted-foreground'>{proposal.summary}</span>
                <span className='hidden line-clamp-2 rounded-md bg-background/60 px-2 py-1.5 text-[11px] leading-4 text-muted-foreground group-hover/proposal:block'>{proposal.instruction}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {reviewProposal && typeof document !== 'undefined' ? createPortal((
        <div aria-label='Review agent proposal' aria-modal='true' className='fixed inset-0 z-[190] grid place-items-center bg-black/60 p-4 backdrop-blur-sm' role='dialog'>
          <section className='flex h-[min(80vh,58rem)] w-[min(76vw,88rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-background shadow-2xl max-lg:w-[calc(100vw-2rem)]'>
            <header className='flex items-start gap-4 border-b border-border/60 px-5 py-4'>
              <div className='min-w-0 flex-1'>
                <p className='font-mono text-[10px] uppercase tracking-wide text-amber-300'>{reviewProposal.anchorType.replace('_', ' ')}</p>
                <h2 className='mt-1 text-base font-semibold'>{reviewProposal.summary}</h2>
                <p className='mt-1 line-clamp-1 text-xs text-muted-foreground'>{reviewProposal.instruction}</p>
              </div>
              <div className='flex shrink-0 items-center gap-1'>
                {(['proposed', 'compare', 'raw'] as const).map(mode => (
                  <button className={reviewMode === mode ? 'rounded-full bg-muted px-3 py-1.5 text-xs text-foreground' : 'rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/50'} key={mode} onClick={() => setReviewMode(mode)} type='button'>{mode}</button>
                ))}
                <button className='inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs hover:bg-muted' disabled={isRevising} onClick={() => setRequestingRevision(current => !current)} type='button'>
                  {isRevising ? <LoaderCircle aria-hidden='true' className='size-3 motion-safe:animate-spin' /> : null}
                  <span role='status'>{isRevising ? (runStatus(revisionRun) ?? 'Sending feedback…') : 'Request changes'}</span>
                </button>
                <button className='ml-2 rounded-full bg-amber-300 px-3 py-1.5 text-xs font-medium text-black hover:bg-amber-200 disabled:opacity-50' disabled={isRevising || resolvingProposal} onClick={() => resolveReviewProposal(acceptProposal)} type='button'>{reviewProposal.followupOfChangeId ? 'Accept & update PR' : 'Accept'}</button>
                <button className='rounded-full px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10 disabled:opacity-50' disabled={isRevising || resolvingProposal} onClick={() => resolveReviewProposal(discardProposal)} type='button'>Discard</button>
                {onReviewProposal ? <button aria-label='Expand proposal review' className='ml-2 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground' onClick={onReviewProposal} title='Expand review' type='button'><Maximize2 className='size-4' /></button> : null}
                <button aria-label='Close proposal review' className='rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground' onClick={() => setReviewProposalId(null)} type='button'><X className='size-4' /></button>
              </div>
            </header>
            {requestingRevision && !isRevising ? (
              <form className='flex flex-wrap items-end gap-2 border-b border-border/60 px-5 py-3' onSubmit={requestRevision}>
                <textarea aria-label='Revision feedback' className='min-w-48 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm' disabled={isRevising} maxLength={4000} onChange={event => setRevisionFeedback(event.target.value)} placeholder='What should change in this proposal?' value={revisionFeedback} />
                <button className='rounded-lg bg-foreground px-3 py-2 text-xs text-background disabled:opacity-50' disabled={isRevising || !revisionFeedback.trim()} type='submit'>Send feedback</button>
              </form>
            ) : null}
            {revisionRun.isFailed && revisionRun.runError?.message ? <p className='px-5 py-2 text-xs text-destructive' role='alert'>{revisionRun.runError.message}</p> : null}
            {error ? <p className='border-b border-rose-500/20 bg-rose-500/10 px-5 py-2 text-sm text-rose-300' role='alert'>{error}</p> : null}
            <div className='min-h-0 flex-1 overflow-y-auto p-5'>
              {reviewMode === 'raw' ? (
                <>
                  <ContentChangeDiff before={reviewProposal.baseContent} after={reviewProposal.proposedContent} />
                  {previousRevision?.id === reviewProposal.id && previousRevision.content !== reviewProposal.proposedContent ? (
                    <details className='mt-4'><summary className='cursor-pointer text-sm'>Changes since previous revision</summary><ContentChangeDiff before={previousRevision.content} after={reviewProposal.proposedContent} /></details>
                  ) : null}
                </>
              ) : reviewMode === 'compare' ? (
                <div className='grid min-h-full gap-5 xl:grid-cols-2'>
                  <section className='min-w-0 rounded-xl border border-border/70 p-5'><h3 className='mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground'>{reviewProposal.followupOfChangeId ? 'Pull Request base' : 'Current'}</h3>{renderProposalContent ? renderProposalContent(reviewProposal.baseContent, { content: reviewProposal.proposedContent, side: 'removed' }) : <pre className='whitespace-pre-wrap text-sm'>{reviewProposal.baseContent}</pre>}</section>
                  <section className='min-w-0 rounded-xl border border-border/70 p-5'><h3 className='mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground'>Proposed</h3>{renderProposalContent ? renderProposalContent(reviewProposal.proposedContent, { content: reviewProposal.baseContent, side: 'added' }) : <pre className='whitespace-pre-wrap text-sm'>{reviewProposal.proposedContent}</pre>}</section>
                </div>
              ) : (
                <article className='mx-auto grid max-w-4xl gap-5'>{renderProposalContent ? renderProposalContent(reviewProposal.proposedContent) : <pre className='whitespace-pre-wrap text-sm'>{reviewProposal.proposedContent}</pre>}</article>
              )}
            </div>
          </section>
        </div>
      ), document.body) : null}
      {open ? (
        <OverlayPortal enabled={Boolean(composerPosition)}>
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
        </OverlayPortal>
      ) : null}
    </div>
  );
};
