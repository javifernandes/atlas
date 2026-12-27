'use client';

import { useGraphQuery } from '@ontahi/react/graph';
import {
  Bot,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  GitPullRequest,
  Lightbulb,
  LoaderCircle,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  workspaceChangeDeliveriesQuery,
  workspaceItemChangeProposalsQuery,
  workspaceOutboundChangesQuery,
} from '@/atlas/workspace/workspace-client-query';
import { cn } from '@/lib/classes';
import { atlasAgentWorkChangedEvent, atlasLocalAgentRunEvent, type AtlasLocalAgentRun } from './agent-work-events';

type AgentWorkControlProps = {
  onOpenItem: (itemId: string) => void;
  resolveItemLabel: (itemId: string) => string;
  workspaceId: string;
};

const formatAge = (value: string) => {
  const elapsed = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(elapsed) || elapsed < 60_000) return 'now';
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
};

export const AgentWorkControl = ({
  onOpenItem,
  resolveItemLabel,
  workspaceId,
}: AgentWorkControlProps) => {
  const [open, setOpen] = useState(false);
  const [localRuns, setLocalRuns] = useState<AtlasLocalAgentRun[]>([]);
  const proposals = useGraphQuery(workspaceItemChangeProposalsQuery, {
    queryKey: ['AtlasItemChangeProposal', 'agent-work', workspaceId],
  });
  const outboundChanges = useGraphQuery(workspaceOutboundChangesQuery, {
    queryKey: ['AtlasOutboundChange', 'agent-work', workspaceId],
  });
  const deliveries = useGraphQuery(workspaceChangeDeliveriesQuery, {
    queryKey: ['AtlasChangeDelivery', 'agent-work', workspaceId],
  });

  const refresh = useCallback(() => {
    void Promise.all([proposals.refetch(), outboundChanges.refetch(), deliveries.refetch()]);
  }, [deliveries.refetch, outboundChanges.refetch, proposals.refetch]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    globalThis.addEventListener(atlasAgentWorkChangedEvent, refresh);
    globalThis.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      globalThis.removeEventListener(atlasAgentWorkChangedEvent, refresh);
      globalThis.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    const trackRun = (event: Event) => {
      const { run, active } = (event as CustomEvent<{ run: AtlasLocalAgentRun; active: boolean }>).detail;
      if (run.workspaceId !== workspaceId) return;
      setLocalRuns(current => {
        const others = current.filter(candidate => candidate.id !== run.id);
        return active ? [...others, run] : others;
      });
    };
    globalThis.addEventListener(atlasLocalAgentRunEvent, trackRun);
    return () => globalThis.removeEventListener(atlasLocalAgentRunEvent, trackRun);
  }, [workspaceId]);

  const pendingChanges = useMemo(
    () => (outboundChanges.data ?? []).filter(change =>
      ['pending-publication', 'publishing', 'failed'].includes(change.status)),
    [outboundChanges.data],
  );
  const recentDeliveries = useMemo(
    () => (deliveries.data ?? []).filter(delivery =>
      ['published', 'reviewing', 'merged', 'failed'].includes(delivery.status)).slice(0, 8),
    [deliveries.data],
  );
  const recentPublishedChanges = useMemo(() => {
    const deliveredChangeIds = new Set((deliveries.data ?? []).map(delivery => delivery.outboundChangeId));
    return (outboundChanges.data ?? []).filter(change =>
      change.status === 'published' && !deliveredChangeIds.has(change.id)).slice(0, 8);
  }, [deliveries.data, outboundChanges.data]);
  const attentionCount = (proposals.data?.length ?? 0) + pendingChanges.length;
  const activeRuns = localRuns.filter(run => run.workspaceId === workspaceId);
  const isWorking = activeRuns.length > 0 || pendingChanges.some(change => change.status === 'publishing');
  const hasFailures = pendingChanges.some(change => change.status === 'failed') ||
    recentDeliveries.some(delivery => delivery.status === 'failed');

  const openItem = (itemId: string) => {
    setOpen(false);
    onOpenItem(itemId);
  };

  return (
    <div className='relative border-l border-border/60 pl-1.5'>
      <button
        aria-expanded={open}
        aria-label={`Agent activity${activeRuns.length ? `, ${activeRuns.length} working` : ''}${attentionCount > 0 ? `, ${attentionCount} needing attention` : ''}`}
        className={cn(
          'relative grid h-9 min-w-10 place-items-center rounded-md px-2 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground',
          open && 'bg-primary/12 text-foreground ring-1 ring-primary/35',
        )}
        onClick={() => setOpen(current => !current)}
        title='Agent activity'
        type='button'
      >
        <span className='relative grid size-5 place-items-center'>
          <Bot className='size-[1.05rem]' />
          {isWorking ? (
            <span className='absolute -right-1 -top-1 size-2 animate-[pulse_1.35s_ease-in-out_infinite] rounded-full bg-emerald-400 shadow-[0_0_0.45rem_rgba(52,211,153,0.28)]' />
          ) : hasFailures ? (
            <span className='absolute -right-1 -top-1 size-2 rounded-full bg-rose-400' />
          ) : attentionCount > 0 ? (
            <span className='absolute -right-1 -top-1 size-2 rounded-full bg-amber-400' />
          ) : null}
          {attentionCount > 0 ? (
            <span className='absolute -right-3 -top-3 grid min-w-4 place-items-center rounded-full bg-amber-400 px-1 text-[9px] font-semibold leading-4 text-black'>
              {attentionCount > 99 ? '99+' : attentionCount}
            </span>
          ) : null}
        </span>
      </button>

      {open ? (
        <section className='absolute right-0 top-[calc(100%+0.65rem)] z-[185] flex max-h-[min(38rem,calc(100vh-6rem))] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border/80 bg-popover/95 text-left shadow-2xl backdrop-blur-xl'>
          <header className='flex items-center gap-3 border-b border-border/60 px-4 py-3'>
            <span className='grid size-8 place-items-center rounded-full bg-primary/10 text-primary'><Bot className='size-4' /></span>
            <div className='min-w-0 flex-1'>
              <h2 className='text-sm font-medium text-foreground'>Agent activity</h2>
              <p className='text-xs text-muted-foreground'>Work requiring review across this Workspace</p>
            </div>
            <button aria-label='Refresh agent activity' className='rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground' onClick={refresh} type='button'>
              <LoaderCircle className={cn('size-3.5', (proposals.isLoading || outboundChanges.isLoading || deliveries.isLoading) && 'animate-spin')} />
            </button>
            <button aria-label='Close agent activity' className='rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground' onClick={() => setOpen(false)} type='button'><X className='size-4' /></button>
          </header>

          <div className='min-h-0 flex-1 space-y-5 overflow-y-auto p-3'>
            {activeRuns.length > 0 ? (
              <section aria-label='In progress'>
                <p className='mb-1.5 px-1 text-xs font-medium text-muted-foreground'>In progress</p>
                {activeRuns.map(run => (
                  <div key={run.id} className='flex items-center gap-2 rounded-xl px-2.5 py-2'>
                    <LoaderCircle aria-hidden='true' className='size-3.5 shrink-0 text-emerald-300 motion-safe:animate-spin' />
                    <div className='min-w-0'>
                      <p className='truncate text-xs font-medium'>{resolveItemLabel(run.itemId)}</p>
                      <p className='text-[11px] text-muted-foreground'>{run.label}</p>
                    </div>
                  </div>
                ))}
              </section>
            ) : null}
            {(proposals.data?.length ?? 0) > 0 ? (
              <div>
                <p className='mb-1.5 px-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>Ready to review · {proposals.data?.length}</p>
                <div className='space-y-1'>
                  {proposals.data?.map(proposal => (
                    <button className='group grid w-full grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-muted/55' key={proposal.id} onClick={() => openItem(proposal.itemId)} type='button'>
                      <Lightbulb className='mt-0.5 size-3.5 text-amber-300' />
                      <span className='min-w-0'>
                        <span className='block truncate text-xs font-medium text-foreground'>{resolveItemLabel(proposal.itemId)}</span>
                        <span className='mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted-foreground'>{proposal.summary}</span>
                      </span>
                      <span className='flex items-center gap-1 font-mono text-[9px] text-muted-foreground'>{formatAge(proposal.createdAt)} <ChevronRight className='size-3 opacity-0 transition-opacity group-hover:opacity-100' /></span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {pendingChanges.length > 0 ? (
              <div>
                <p className='mb-1.5 px-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>Delivery · {pendingChanges.length}</p>
                <div className='space-y-1'>
                  {pendingChanges.map(change => (
                    <button className='group grid w-full grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-muted/55' key={change.id} onClick={() => openItem(change.itemId)} type='button'>
                      {change.status === 'publishing' ? <LoaderCircle className='mt-0.5 size-3.5 animate-spin text-emerald-300' /> : change.status === 'failed' ? <CircleAlert className='mt-0.5 size-3.5 text-rose-300' /> : <GitPullRequest className='mt-0.5 size-3.5 text-emerald-300' />}
                      <span className='min-w-0'>
                        <span className='block truncate text-xs font-medium text-foreground'>{resolveItemLabel(change.itemId)}</span>
                        <span className='mt-0.5 block truncate text-[11px] text-muted-foreground'>{change.status.replace('-', ' ')} · {change.sourcePath}</span>
                      </span>
                      <ChevronRight className='mt-0.5 size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100' />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {recentDeliveries.length > 0 ? (
              <div>
                <p className='mb-1.5 px-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>Recent outcomes</p>
                <div className='space-y-1'>
                  {recentDeliveries.map(delivery => (
                    <div className='grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl px-2.5 py-2 hover:bg-muted/55' key={delivery.id}>
                      {delivery.status === 'failed' ? <CircleAlert className='mt-0.5 size-3.5 text-rose-300' /> : <GitPullRequest className='mt-0.5 size-3.5 text-emerald-300' />}
                      <button className='min-w-0 text-left' onClick={() => openItem(delivery.itemId)} type='button'>
                        <span className='block truncate text-xs font-medium text-foreground'>{resolveItemLabel(delivery.itemId)}</span>
                        <span className='mt-0.5 block truncate text-[11px] text-muted-foreground'>{delivery.provider} {delivery.externalKind ?? delivery.mode} · {delivery.status}</span>
                      </button>
                      {delivery.externalUrl ? <a aria-label='Open external delivery' className='rounded p-1 text-muted-foreground hover:text-foreground' href={delivery.externalUrl} rel='noreferrer' target='_blank'><ExternalLink className='size-3.5' /></a> : <span className='font-mono text-[9px] text-muted-foreground'>{formatAge(delivery.updatedAt)}</span>}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {recentPublishedChanges.length > 0 ? (
              <div>
                {recentDeliveries.length === 0 ? <p className='mb-1.5 px-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>Recent outcomes</p> : null}
                <div className='space-y-1'>
                  {recentPublishedChanges.map(change => (
                    <div className='grid grid-cols-[auto_1fr_auto] items-start gap-2 rounded-xl px-2.5 py-2 hover:bg-muted/55' key={change.id}>
                      <GitPullRequest className='mt-0.5 size-3.5 text-emerald-300' />
                      <button className='min-w-0 text-left' onClick={() => openItem(change.itemId)} type='button'>
                        <span className='block truncate text-xs font-medium text-foreground'>{resolveItemLabel(change.itemId)}</span>
                        <span className='mt-0.5 block truncate text-[11px] text-muted-foreground'>{change.repository} pull request · published</span>
                      </button>
                      {change.pullRequestUrl ? <a aria-label='Open external delivery' className='rounded p-1 text-muted-foreground hover:text-foreground' href={change.pullRequestUrl} rel='noreferrer' target='_blank'><ExternalLink className='size-3.5' /></a> : <span className='font-mono text-[9px] text-muted-foreground'>{formatAge(change.updatedAt)}</span>}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {activeRuns.length === 0 && attentionCount === 0 && recentDeliveries.length === 0 && recentPublishedChanges.length === 0 ? (
              <div className='grid place-items-center gap-2 py-10 text-center'>
                <span className='grid size-10 place-items-center rounded-full bg-muted/50'><Bot className='size-4 text-muted-foreground' /></span>
                <div><p className='text-sm text-foreground'>No agent work yet</p><p className='mt-1 text-xs text-muted-foreground'>Suggestions and deliveries will stay visible here.</p></div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
};
