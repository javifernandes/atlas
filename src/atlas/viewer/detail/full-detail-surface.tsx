import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Network,
  Maximize2,
} from 'lucide-react';
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ScrollableOverflow } from '@/components/scrollable-overflow';
import type {
  PlanWorkstreamEdge,
  PlanWorkstreamEvidence,
  PlanWorkstreamNode,
  PlanWorkstreamRelease,
} from '@/atlas/model/snapshot';
import { getItemKindPresentation } from '@/atlas/viewer/item-kind-presentations';
import {
  PlanTitle,
} from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import {
  extractMarkdownSections,
  getMarkdownSectionGroups,
  omitMarkdownSection,
  parseMarkdownDocument,
} from '../markdown/markdown-document';
import { MarkdownSectionIndex } from '../markdown/markdown-section-index';
import { type SemanticSignal } from '../markdown/semantic-signals';
import {
  DetailContentError,
  DetailContentLoading,
  type NodeContentState,
} from './detail-content-state';
import {
  PlanPullRequestTimeline,
  PullRequestEvidenceSection,
  ReleaseSourceSection,
} from './detail-evidence';
import {
  EvolutionBoardColumn,
  EvolutionEntryList,
  getEvolutionEntries,
  getNodeBreadcrumb,
  getPackageEvolutionEntries,
} from './detail-evolution';
import {
  RelationList,
  getContextHierarchyRelations,
  mergeDrawerRelations,
} from './detail-relations';
import {
  fullMarkdownModalTabs,
  type FullMarkdownModalTab,
} from './detail-tabs';
import {
  ItemKindOverview,
  sourceFileHref,
} from './item-kind-overview';
import { statusDotClassName } from '../explorer-presentation';
import { SubplanProgress } from './subplan-progress';
import { type MarkdownRenderContext } from '../markdown/markdown-references';
import { renderMarkdownBody } from '../markdown/render-markdown';
import { SemanticSignalList } from '../markdown/semantic-signal-list';
import { SourceMetadataValue, normalizeMetadataKey } from './source-metadata';
import { getDetailEvidence, getDetailReleases } from './detail-evidence-model';
import { ItemContentLanguage } from './item-content-language';
import { usePublishedItemTranslations } from './use-published-item-translations';
import { ItemChangeProposalControl } from './plan-agent-control';
import { ContentChangeDiff } from './content-change-diff';
import { useGraphQuery, useOperation } from '@ontahi/react/graph';
import {
  itemChangeProposalsQuery,
  outboundChangesQuery,
} from '@/atlas/workspace/workspace-client-query';
import { AtlasWorkspaceAgentClient } from '@/atlas/client/workspace-agent-run';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';

type ProposalReviewMode = 'current' | 'proposed' | 'compare' | 'raw';

type ReadyItemChangeProposal = {
  id: string;
  summary: string;
  baseContent: string;
  proposedContent: string;
};

type OutboundChangeSummary = {
  id: string;
  status: 'pending-publication' | 'publishing' | 'published' | 'failed' | 'superseded';
  pullRequestUrl: string | null;
  publicationError: string | null;
};

const FullDetailSurfaceContent = ({
  activeTab,
  edges,
  evidence,
  releases,
  nodesById,
  nodesByPath,
  nodesBySemanticId,
  node,
  navigationBackNode,
  projectMemberships,
  getNodeHref,
  getTabHref,
  onActiveTabChange,
  onClose,
  onNavigateBack,
  onReturnToMap,
  onOpenFull,
  semanticSignals,
  contentStatus,
  projectionRevision,
  workspaceSlug,
  workspaceId,
  readyProposal,
  readyProposalCount = 0,
  onDiscardProposal,
  onAcceptProposal,
  onProposalResolved,
  outboundChange,
  onPublishOutboundChange,
  publicationError,
}: {
  activeTab: FullMarkdownModalTab;
  edges: PlanWorkstreamEdge[];
  evidence: PlanWorkstreamEvidence[];
  releases: PlanWorkstreamRelease[];
  nodesById: Map<string, PlanWorkstreamNode>;
  nodesByPath: Map<string, PlanWorkstreamNode>;
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  node: PlanWorkstreamNode;
  navigationBackNode: PlanWorkstreamNode | null;
  projectMemberships: PlanWorkstreamNode[];
  getNodeHref: (nodeId: string) => string;
  getTabHref: (tab: FullMarkdownModalTab) => string;
  onActiveTabChange: (tab: FullMarkdownModalTab) => void;
  onClose: () => void;
  onNavigateBack: () => void;
  onReturnToMap: () => void;
  onOpenFull: (nodeId: string) => void;
  semanticSignals: SemanticSignal[];
  contentStatus: NodeContentState['status'];
  projectionRevision: string;
  workspaceSlug?: string;
  workspaceId?: string;
  readyProposal?: ReadyItemChangeProposal;
  readyProposalCount?: number;
  onDiscardProposal?: () => void;
  onAcceptProposal?: () => void;
  onProposalResolved?: () => void;
  outboundChange?: OutboundChangeSummary;
  onPublishOutboundChange?: () => void;
  publicationError?: string | null;
}) => {
  const [permalinkCopied, setPermalinkCopied] = useState(false);
  const [sourceFileCopied, setSourceFileCopied] = useState(false);
  const [proposalReviewMode, setProposalReviewMode] = useState<ProposalReviewMode>('current');
  const [contentScroll, setContentScroll] = useState({
    isScrollable: false,
    progress: 0,
    visibleRatio: 1,
  });
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const parsedDocument = useMemo(() => parseMarkdownDocument(node), [node]);
  const proposedNode = useMemo(
    () => readyProposal ? { ...node, markdown: readyProposal.proposedContent } : null,
    [node, readyProposal],
  );
  const proposedDocument = useMemo(
    () => proposedNode ? parseMarkdownDocument(proposedNode) : null,
    [proposedNode],
  );
  const sourceMetadata = useMemo(() => {
    const visible = parsedDocument.metadata.filter(
      item => normalizeMetadataKey(item.key) !== 'parent',
    );
    const primaryOrder = ['title', 'id', 'kind', 'status', 'horizon', 'typeof', 'sourcecommit'];
    const primary = primaryOrder.flatMap(key => {
      const item = visible.find(candidate => normalizeMetadataKey(candidate.key) === key);

      return item ? [item] : [];
    });
    const primaryKeys = new Set(primary.map(item => item.key));

    return {
      primary,
      remaining: visible.filter(item => !primaryKeys.has(item.key)),
    };
  }, [parsedDocument.metadata]);
  const originalLocale = parsedDocument.metadata.find(
    item => normalizeMetadataKey(item.key) === 'lang',
  )?.value;
  const sourceHref = sourceFileHref(node);
  const sourceFilePath = node.sourcePath ?? node.sourceFilePath ?? node.path;
  const overviewRendersMarkdown =
    getItemKindPresentation(node.kind).detail?.renderMarkdown !== false;
  const { selected: translation, setLocale, translations } = usePublishedItemTranslations(
    overviewRendersMarkdown && node.id.startsWith('atlas:') && contentStatus === 'loaded'
      ? node.id
      : undefined,
    workspaceSlug,
    projectionRevision,
  );
  const overviewUsesDedicatedSurface =
    activeTab === 'overview' &&
    getItemKindPresentation(node.kind).detail?.overview === 'interaction-details';
  const markdownContext = useMemo<MarkdownRenderContext>(
    () => ({
      nodesById,
      nodesByPath,
      nodesBySemanticId,
      onOpenFull,
      sourceNode: node,
      workspaceSlug,
    }),
    [node, nodesById, nodesByPath, nodesBySemanticId, onOpenFull, workspaceSlug],
  );
  const proposedMarkdownContext = useMemo<MarkdownRenderContext | null>(
    () => proposedNode ? { ...markdownContext, sourceNode: proposedNode, workspaceSlug: undefined } : null,
    [markdownContext, proposedNode],
  );

  useEffect(() => {
    setProposalReviewMode(readyProposal ? 'proposed' : 'current');
  }, [node.id, readyProposal?.id]);
  const futureSignals = semanticSignals.filter(
    signal => signal.kind === 'future' || signal.kind === 'question',
  );
  const tensionSignals = semanticSignals.filter(signal => signal.kind === 'tension');
  const evolutionSignals = semanticSignals.filter(
    signal => signal.kind === 'decision' || signal.kind === 'evidence',
  );
  const evolutionEntries = useMemo(
    () =>
      getItemKindPresentation(node.kind).evolution === 'descendant-plans'
        ? getPackageEvolutionEntries(node.id, edges, nodesById)
        : getEvolutionEntries(node.id, edges, nodesById),
    [edges, node.id, node.kind, nodesById],
  );
  const nodeReleases = useMemo(
    () => getDetailReleases(node.id, evolutionEntries, releases),
    [evolutionEntries, node.id, releases],
  );
  const nodeEvidenceProjection = useMemo(
    () => getDetailEvidence(node.id, evolutionEntries, evidence),
    [evidence, evolutionEntries, node.id],
  );
  const nodeEvidence = nodeEvidenceProjection.evidence;
  const planPullRequests = node.kind === 'plan'
    ? nodeEvidence.filter(binding => binding.targetNodeId === node.id)
    : [];
  const incoming = useMemo(() => edges.filter(edge => edge.to === node.id), [edges, node.id]);
  const outgoing = useMemo(() => edges.filter(edge => edge.from === node.id), [edges, node.id]);
  const { hierarchy, relations } = useMemo(
    () => mergeDrawerRelations(node.id, incoming, outgoing),
    [incoming, node.id, outgoing],
  );
  const typeRelations = useMemo(
    () => relations.filter(relation => relation.kind === 'type-of'),
    [relations],
  );
  const contextualRelations = useMemo(
    () => relations.filter(relation => relation.kind !== 'type-of'),
    [relations],
  );
  const contextHierarchy = useMemo(() => getContextHierarchyRelations(hierarchy), [hierarchy]);
  const goalNavigationTitle = node.kind === 'goal' ? 'Related Plans' : 'Related Goals';
  const goalNavigationTargets = (node.kind === 'goal' ? incoming : outgoing)
    .filter(edge => edge.kind === 'advances')
    .flatMap(edge => {
      const target = nodesById.get(node.kind === 'goal' ? edge.from : edge.to);
      return target?.kind === (node.kind === 'goal' ? 'plan' : 'goal') ? [target] : [];
    });
  const goalNavigation = goalNavigationTargets.length > 0 ? (
    <nav aria-label={goalNavigationTitle} className='my-3 grid gap-2'>
      <h3 className='font-mono text-[10px] uppercase tracking-wide text-muted-foreground'>
        {goalNavigationTitle}
      </h3>
      <ul className='grid gap-1.5'>
        {goalNavigationTargets.map(target => (
          <li key={target.id}>
            <a
              href={getNodeHref(target.id)}
              className='block rounded border border-border/70 px-2 py-1.5 hover:border-primary/50 hover:text-foreground'
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpenFull(target.id);
              }}
            >
              <PlanTitle node={target} />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  ) : null;
  const breadcrumb = useMemo(
    () => getNodeBreadcrumb(node.id, edges, nodesById),
    [edges, node.id, nodesById],
  );
  const parentNode = useMemo(() => {
    const parentEdge = edges.find(edge => edge.kind === 'contains' && edge.to === node.id);

    return parentEdge ? (nodesById.get(parentEdge.from) ?? null) : null;
  }, [edges, node.id, nodesById]);
  const childNodes = useMemo(
    () =>
      outgoing
        .filter(edge => edge.kind === 'contains')
        .map(edge => nodesById.get(edge.to))
        .filter((child): child is PlanWorkstreamNode => Boolean(child)),
    [nodesById, outgoing],
  );
  const overviewBody = useMemo(() => {
    const body = translation
      ? parseMarkdownDocument({ ...node, markdown: translation.markdown }).body
      : parsedDocument.body;
    return childNodes.length > 0 ? omitMarkdownSection(body, 'Child Items') : body;
  }, [childNodes.length, node, parsedDocument.body, translation]);
  const markdownSections = useMemo(() => extractMarkdownSections(overviewBody), [overviewBody]);
  const markdownSectionGroups = useMemo(
    () => getMarkdownSectionGroups(markdownSections, node),
    [markdownSections, node],
  );
  const hasOverviewSidebar =
    markdownSectionGroups.length > 0 || planPullRequests.length > 0 || goalNavigationTargets.length > 0;
  const pastEntries = evolutionEntries.filter(entry => entry.stage === 'past');
  const currentEntries = evolutionEntries.filter(entry => entry.stage === 'now');
  const nextEntries = evolutionEntries.filter(entry => entry.node.statusGroup === 'next');
  const laterEntries = evolutionEntries.filter(
    entry => entry.stage === 'future' && !nextEntries.includes(entry),
  );
  const hasEvolutionContent =
    evolutionEntries.length > 0 ||
    nodeEvidence.length > 0 ||
    nodeReleases.length > 0 ||
    futureSignals.length > 0 ||
    tensionSignals.length > 0 ||
    evolutionSignals.length > 0;
  const hasContextContent =
    breadcrumb.length > 0 || contextHierarchy.length > 0 || relations.length > 0;

  useEffect(() => {
    setPermalinkCopied(false);
    setSourceFileCopied(false);
  }, [activeTab, node.id]);

  useLayoutEffect(() => {
    const viewport = contentScrollRef.current;
    if (!viewport) return;

    viewport.scrollTop = 0;
    let displayedProgress = 0;
    let targetProgress = 0;
    let animationFrame: number | null = null;
    const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const animateProgress = () => {
      const distance = targetProgress - displayedProgress;
      displayedProgress =
        Math.abs(distance) < 0.0005 ? targetProgress : displayedProgress + distance * 0.18;
      setContentScroll(current => ({ ...current, progress: displayedProgress }));

      if (displayedProgress !== targetProgress) {
        animationFrame = globalThis.requestAnimationFrame(animateProgress);
      } else {
        animationFrame = null;
      }
    };
    const update = (immediate = false) => {
      const scrollable = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      targetProgress = scrollable > 0 ? viewport.scrollTop / scrollable : 0;
      const visibleRatio =
        viewport.scrollHeight > 0
          ? Math.min(1, viewport.clientHeight / viewport.scrollHeight)
          : 1;

      if (immediate) {
        displayedProgress = targetProgress;
      }

      setContentScroll({
        isScrollable: scrollable > 1,
        progress: displayedProgress,
        visibleRatio,
      });

      if (!immediate && animationFrame === null) {
        animationFrame = globalThis.requestAnimationFrame(animateProgress);
      }
    };
    update(true);
    const handleScroll = () => update(reduceMotion);
    const handleResize = () => update(true);
    viewport.addEventListener('scroll', handleScroll, { passive: true });
    const smoothResizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(handleResize);
    smoothResizeObserver?.observe(viewport);
    const content = viewport.firstElementChild;
    if (content) smoothResizeObserver?.observe(content);

    return () => {
      viewport.removeEventListener('scroll', handleScroll);
      smoothResizeObserver?.disconnect();
      if (animationFrame !== null) globalThis.cancelAnimationFrame(animationFrame);
    };
  }, [activeTab, contentStatus, node.id]);

  return (
    <div
      aria-label={`${node.shortTitle} detail`}
      className='fixed inset-0 z-[120] bg-background'
      role='dialog'
    >
      <div
        className='flex h-full w-full flex-col overflow-hidden bg-background'
      >
        <header className='relative border-b border-border/70 px-4 pb-2.5 pt-2.5 sm:px-5'>
          <div className='grid min-h-8 grid-cols-[minmax(0,1fr)_auto_minmax(6rem,1fr)] items-center gap-3 lg:pl-14 lg:pr-14'>
            <div className='flex min-w-0 flex-wrap items-center gap-2'>
              <span className={cn('size-2 rounded-full', statusDotClassName(node.statusGroup))} />
              <span className='font-mono text-xs uppercase text-muted-foreground'>{node.kind}</span>
              <span className='font-mono text-xs text-muted-foreground'>{node.status}</span>
              {node.workClassification ? (
                <span
                  aria-label='Work classification'
                  className='inline-flex flex-wrap items-center gap-1.5'
                >
                  <span className='rounded-full border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 font-mono text-[10px] text-violet-200'>
                    {node.workClassification.nature}
                  </span>
                  {node.workClassification.impactScopes.map(scope => (
                    <span
                      key={scope}
                      className='rounded-full border border-border/70 bg-muted/35 px-2 py-0.5 font-mono text-[10px] text-muted-foreground'
                    >
                      {scope}
                    </span>
                  ))}
                  {node.workClassification.compatibility ? (
                    <span className='rounded-full border border-emerald-400/25 bg-emerald-400/8 px-2 py-0.5 font-mono text-[10px] text-emerald-200'>
                      {node.workClassification.compatibility}
                    </span>
                  ) : null}
                </span>
              ) : null}
              {projectMemberships.map(project => (
                <span
                  key={project.id}
                  aria-label={`Project: ${project.shortTitle}`}
                  className='inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/35 bg-primary/8 px-2 py-0.5 text-[11px] text-foreground'
                  title={project.path ?? project.semanticId}
                >
                  <span className='font-mono text-[9px] uppercase text-muted-foreground'>
                    Project
                  </span>
                  <PlanTitle node={project} titleClassName='truncate font-medium' />
                </span>
              ))}
            </div>

            {parentNode ? (
              <nav aria-label='Parent node' className='flex min-w-0 justify-center'>
                <a
                  aria-label={`Parent node: ${parentNode.shortTitle}`}
                  className='group/parent inline-flex max-w-[min(20rem,36vw)] items-center gap-2 rounded-full px-3 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground'
                  href={getNodeHref(parentNode.id)}
                  title={parentNode.path ?? parentNode.semanticId}
                  onClick={event => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    ) {
                      return;
                    }

                    event.preventDefault();
                    onOpenFull(parentNode.id);
                  }}
                >
                  <ArrowUp className='size-3.5 shrink-0 transition-transform group-hover/parent:-translate-y-0.5' />
                  <span className='font-mono text-[9px] uppercase text-muted-foreground/70'>
                    Parent
                  </span>
                  <PlanTitle node={parentNode} titleClassName='truncate font-medium' />
                </a>
              </nav>
            ) : (
              <span />
            )}
          </div>

          <div className='mt-1 grid min-w-0 items-center gap-x-3 gap-y-1 md:grid-cols-[minmax(0,1fr)_auto]'>
            <div className='flex min-w-0 items-center gap-2'>
              <button
                type='button'
                aria-label={
                  navigationBackNode
                    ? `Back to ${navigationBackNode.shortTitle}`
                    : 'Back to Workspace graph'
                }
                className='grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground'
                title={navigationBackNode ? `Back to ${navigationBackNode.shortTitle}` : 'Back to Workspace graph'}
                onClick={navigationBackNode ? onNavigateBack : onClose}
              >
                <ArrowLeft className='size-4' />
              </button>
              <button
                type='button'
                aria-label='Return to ontology map'
                className='grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground'
                title='Return to ontology map'
                onClick={onReturnToMap}
              >
                <Network className='size-4' />
              </button>
              <h2 className='min-w-0 overflow-hidden text-2xl font-semibold leading-tight tracking-tight' title={node.shortTitle}>
                <PlanTitle className='flex max-w-full' node={node} titleClassName='truncate' />
              </h2>
              <button
                type='button'
                aria-label={permalinkCopied ? 'Permalink copied' : 'Copy permalink'}
                className='grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground/65 transition-colors hover:bg-muted/55 hover:text-foreground'
                title={permalinkCopied ? 'Permalink copied' : 'Copy permalink'}
                onClick={() => {
                  const permalink = new URL(getTabHref(activeTab), globalThis.location.href).href;

                  void globalThis.navigator.clipboard.writeText(permalink).then(() => {
                    setPermalinkCopied(true);
                  });
                }}
              >
                {permalinkCopied ? <Check className='size-3.5' /> : <Link2 className='size-3.5' />}
              </button>
              {node.kind === 'plan' ? (
                <SubplanProgress body={parsedDocument.body} context={markdownContext} edges={edges} />
              ) : null}
              {node.kind !== 'plan' && workspaceId ? (
                <ItemChangeProposalControl
                  itemId={node.id}
                  onProposalResolved={onProposalResolved}
                  onReviewProposal={() => setProposalReviewMode('proposed')}
                  renderProposalContent={(content, comparison) => {
                    const proposalNode = { ...node, markdown: content };
                    const proposalDocument = parseMarkdownDocument(proposalNode);

                    return renderMarkdownBody(proposalDocument.body, {
                      ...markdownContext,
                      workspaceSlug: undefined,
                      sourceNode: proposalNode,
                    }, comparison ? {
                      otherBody: parseMarkdownDocument({ ...node, markdown: comparison.content }).body,
                      side: comparison.side,
                    } : undefined);
                  }}
                  selectionRootRef={contentScrollRef}
                  workspaceId={workspaceId}
                />
              ) : null}
            </div>
            <nav aria-label='Detail sections' className='flex min-w-0 gap-1 overflow-x-auto'>
              {fullMarkdownModalTabs.map(tab => (
                <a
                  key={tab}
                  aria-current={activeTab === tab ? 'page' : undefined}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                    activeTab === tab
                      ? 'bg-primary/12 text-foreground'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                  href={getTabHref(tab)}
                  onClick={event => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    ) {
                      return;
                    }

                    event.preventDefault();
                    onActiveTabChange(tab);
                  }}
                >
                  {tab}
                </a>
              ))}
            </nav>
          </div>
        </header>

        {activeTab === 'overview' ? (
          <ItemContentLanguage
            originalLocale={typeof originalLocale === 'string' ? originalLocale : undefined}
            selected={translation}
            translations={translations}
            onLocaleChange={setLocale}
          />
        ) : null}

        {activeTab === 'overview' && readyProposal ? (
          <div className='flex items-center justify-between gap-3 border-y border-border/60 bg-amber-500/[0.04] px-6 py-2'>
            <p className='min-w-0 truncate text-xs text-muted-foreground'>
              <span className='font-medium text-foreground'>Agent proposal{readyProposalCount > 1 ? ` · 1 of ${readyProposalCount}` : ''}:</span> {readyProposal.summary}
            </p>
            <div className='flex shrink-0 rounded-md border border-border bg-background p-0.5'>
              {(['current', 'proposed', 'compare', 'raw'] as const).map(mode => (
                <button
                  aria-pressed={proposalReviewMode === mode}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs capitalize text-muted-foreground',
                    proposalReviewMode === mode && 'bg-muted text-foreground',
                  )}
                  key={mode}
                  onClick={() => setProposalReviewMode(mode)}
                  type='button'
                >
                  {mode}
                </button>
              ))}
              <button
                className='ml-1 rounded bg-amber-300 px-2.5 py-1 text-xs font-medium text-black hover:bg-amber-200'
                onClick={onAcceptProposal}
                type='button'
              >
                Accept
              </button>
              <button
                className='ml-1 rounded px-2.5 py-1 text-xs text-rose-400 hover:bg-rose-500/10'
                onClick={onDiscardProposal}
                type='button'
              >
                Discard
              </button>
            </div>
          </div>
        ) : null}

        {activeTab === 'overview' && outboundChange ? (
          <div className='flex items-center gap-2 border-y border-emerald-400/20 bg-emerald-500/[0.05] px-6 py-2 text-xs text-muted-foreground'>
            <Check className='size-3.5 text-emerald-400' />
            <span className='min-w-0 flex-1'>
              {outboundChange.status === 'published' ? 'Published as a Pull Request.' :
                outboundChange.status === 'publishing' ? 'Publishing accepted change to GitHub…' :
                  outboundChange.status === 'failed' ? (publicationError ?? outboundChange.publicationError ?? 'Publication failed.') :
                    'Accepted change pending publication to Git.'}
            </span>
            {outboundChange.status === 'published' && outboundChange.pullRequestUrl ? (
              <a className='inline-flex items-center gap-1 font-medium text-emerald-300 hover:text-emerald-200' href={outboundChange.pullRequestUrl} rel='noreferrer' target='_blank'>Open PR <ExternalLink className='size-3' /></a>
            ) : outboundChange.status === 'pending-publication' || outboundChange.status === 'failed' ? (
              <button className='rounded bg-emerald-300 px-2.5 py-1 font-medium text-black hover:bg-emerald-200' onClick={onPublishOutboundChange} type='button'>
                {outboundChange.status === 'failed' ? 'Retry publication' : 'Publish PR'}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className='relative min-h-0 flex-1'>
          <div
            ref={contentScrollRef}
            id='full-detail-content-scroll'
            className={cn(
              'h-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              overviewUsesDedicatedSurface
                ? 'overflow-y-auto'
                : 'overflow-y-auto px-8 py-8 sm:px-12 sm:py-10 lg:px-16 xl:px-20',
            )}
          >
          {activeTab === 'overview' && readyProposal && proposalReviewMode !== 'current' && proposedDocument && proposedMarkdownContext ? (
            <div className='grid min-h-full content-start gap-5'>
              {proposalReviewMode === 'raw' ? (
                <ContentChangeDiff before={readyProposal.baseContent} after={readyProposal.proposedContent} />
              ) : proposalReviewMode === 'compare' ? (
                <div className='grid gap-5 xl:grid-cols-2'>
                  <section className='min-w-0 rounded-xl border border-border/70 bg-background p-5'>
                    <h3 className='mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground'>Current</h3>
                    {renderMarkdownBody(parsedDocument.body, { ...markdownContext, workspaceSlug: undefined }, {
                      otherBody: proposedDocument.body, side: 'removed',
                    })}
                  </section>
                  <section className='min-w-0 rounded-xl border border-border/70 bg-background p-5'>
                    <h3 className='mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground'>Proposed</h3>
                    {renderMarkdownBody(proposedDocument.body, proposedMarkdownContext, {
                      otherBody: parsedDocument.body, side: 'added',
                    })}
                  </section>
                </div>
              ) : (
                <article className='grid min-w-0 content-start gap-5 overflow-hidden break-words'>
                  <ItemKindOverview context={proposedMarkdownContext} />
                  {overviewRendersMarkdown ? renderMarkdownBody(proposedDocument.body, proposedMarkdownContext) : null}
                </article>
              )}
            </div>
          ) : activeTab === 'overview' ? contentStatus === 'loading' ? (
            <DetailContentLoading node={node} />
          ) : contentStatus === 'error' || contentStatus === 'session-expired' ? (
            <DetailContentError node={node} sessionExpired={contentStatus === 'session-expired'} />
          ) : (
            <div
              className={cn(
                overviewUsesDedicatedSurface
                  ? 'h-full min-h-0 min-w-0'
                  : 'grid min-h-full min-w-0 content-start items-start gap-6',
                overviewRendersMarkdown && hasOverviewSidebar &&
                  'xl:grid-cols-[minmax(0,1fr)_12rem]',
              )}
            >
              <article
                className={cn(
                  overviewUsesDedicatedSurface
                    ? 'h-full min-h-0 min-w-0 max-w-full overflow-hidden'
                    : 'grid min-w-0 max-w-full content-start gap-5 overflow-hidden break-words [&>*]:min-w-0 [&>*]:max-w-full',
                  overviewRendersMarkdown && hasOverviewSidebar && 'xl:pr-2',
                )}
              >
                {goalNavigation ? <div className='xl:hidden'>{goalNavigation}</div> : null}
                <ItemKindOverview context={markdownContext} />
                {node.semanticId === 'spec-workstream-atlas.atlas-experiences.micelio-presentation' ? (
                  <div className='relative'>
                    <iframe
                      className='block aspect-video w-full rounded-lg border bg-[#11171e]'
                      src='/micelio/index.html'
                      title='Presentación Micelio'
                      allowFullScreen
                    />
                    <a
                      aria-label='Abrir presentación en pantalla completa'
                      className='absolute right-2 top-2 grid size-8 place-items-center rounded-md border border-white/20 bg-[#11171e] text-slate-300 hover:bg-slate-700 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300'
                      href='/micelio/index.html'
                      title='Abrir presentación en pantalla completa'
                    >
                      <Maximize2 aria-hidden='true' className='size-4' />
                    </a>
                  </div>
                ) : null}
                {overviewRendersMarkdown ? (
                  translation ? (
                    <div className='grid min-w-0 gap-5' lang={translation.locale}>
                      {renderMarkdownBody(overviewBody, markdownContext)}
                    </div>
                  ) : renderMarkdownBody(overviewBody, markdownContext)
                ) : null}
              </article>
              {contentStatus === 'loaded' && overviewRendersMarkdown ? (
                <MarkdownSectionIndex groups={markdownSectionGroups}>
                  {goalNavigation ? <div className='hidden xl:block'>{goalNavigation}</div> : null}
                  {planPullRequests.length > 0 && (
                    <PlanPullRequestTimeline key={node.id} evidence={planPullRequests} />
                  )}
                </MarkdownSectionIndex>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'evolution' ? (
            <div className='min-h-0 px-1 sm:px-2 lg:h-full'>
              {hasEvolutionContent ? (
                <div className='flex min-h-0 flex-col gap-6 lg:h-full'>
                  <div className='grid min-h-0 flex-1 gap-4 lg:grid-cols-4 lg:gap-0'>
                    <EvolutionBoardColumn
                      count={pastEntries.length + evolutionSignals.length}
                      subtitle='Materialized shapes and decisions that explain how this shape arrived here.'
                      title='Past'
                    >
                      <EvolutionEntryList
                        entries={pastEntries}
                        markdownContext={markdownContext}
                        onOpenFull={onOpenFull}
                      />
                      <SemanticSignalList
                        markdownContext={markdownContext}
                        nodesById={nodesById}
                        onOpenFull={onOpenFull}
                        signals={evolutionSignals}
                      />
                    </EvolutionBoardColumn>

                    <EvolutionBoardColumn
                      count={currentEntries.length + tensionSignals.length}
                      subtitle={
                        node.kind === 'package'
                          ? 'Active Plans and current pressure on the Package.'
                          : 'Active Plans and current pressure on the shape.'
                      }
                      title='Now'
                    >
                      <EvolutionEntryList
                        entries={currentEntries}
                        markdownContext={markdownContext}
                        onOpenFull={onOpenFull}
                      />
                      <SemanticSignalList
                        markdownContext={markdownContext}
                        nodesById={nodesById}
                        onOpenFull={onOpenFull}
                        signals={tensionSignals}
                      />
                    </EvolutionBoardColumn>

                    <EvolutionBoardColumn
                      count={nextEntries.length}
                      subtitle='Promoted branches that look like the next concrete work.'
                      title='Next'
                    >
                      <EvolutionEntryList
                        entries={nextEntries}
                        markdownContext={markdownContext}
                        onOpenFull={onOpenFull}
                      />
                    </EvolutionBoardColumn>

                    <EvolutionBoardColumn
                      count={laterEntries.length + futureSignals.length}
                      subtitle='Ideas, possibilities, questions, and not-yet-grounded branches.'
                      title='Later'
                    >
                      <EvolutionEntryList
                        entries={laterEntries}
                        markdownContext={markdownContext}
                        onOpenFull={onOpenFull}
                      />
                      <SemanticSignalList
                        markdownContext={markdownContext}
                        nodesById={nodesById}
                        onOpenFull={onOpenFull}
                        signals={futureSignals}
                      />
                    </EvolutionBoardColumn>
                  </div>

                  <PullRequestEvidenceSection
                    evidence={nodeEvidence}
                    releases={nodeReleases}
                    viaPlanLabelByEvidenceId={nodeEvidenceProjection.viaPlanLabelByEvidenceId}
                  />
                </div>
              ) : (
                <p className='text-sm leading-6 text-muted-foreground'>
                  No local evolution yet. Child shapes, shaping work, and targeted semantic signals
                  will appear here as this shape gets developed.
                </p>
              )}
            </div>
          ) : null}

          {activeTab === 'context' ? (
            <div className='grid gap-6 px-1 sm:px-2'>
              {hasContextContent ? (
                <>
                  {breadcrumb.length > 0 ? (
                    <section className='grid gap-2'>
                      <h3 className='font-mono text-xs uppercase text-muted-foreground'>Path</h3>
                      <div className='flex flex-wrap items-center gap-2'>
                        {breadcrumb.map((crumb, crumbIndex) => (
                          <Fragment key={crumb.id}>
                            {crumbIndex > 0 ? (
                              <span className='text-xs text-muted-foreground/50'>/</span>
                            ) : null}
                            <button
                              type='button'
                              className='inline-flex max-w-full items-center rounded-md border border-border/70 bg-background/65 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground'
                              title={crumb.path ?? crumb.semanticId}
                              onClick={() => onOpenFull(crumb.id)}
                            >
                              <PlanTitle node={crumb} titleClassName='truncate' />
                            </button>
                          </Fragment>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {typeRelations.length > 0 ? (
                    <section className='grid gap-2'>
                      <h3 className='font-mono text-xs uppercase text-muted-foreground'>Type</h3>
                      <RelationList
                        nodesById={nodesById}
                        onSelect={onOpenFull}
                        relations={typeRelations}
                      />
                    </section>
                  ) : null}

                  {contextHierarchy.length > 0 ? (
                    <section className='grid gap-2'>
                      <h3 className='font-mono text-xs uppercase text-muted-foreground'>
                        Structure Context
                      </h3>
                      <RelationList
                        nodesById={nodesById}
                        onSelect={onOpenFull}
                        relations={contextHierarchy}
                      />
                    </section>
                  ) : null}

                  {contextualRelations.length > 0 ? (
                    <section className='grid gap-2'>
                      <h3 className='font-mono text-xs uppercase text-muted-foreground'>
                        Relations
                      </h3>
                      <RelationList
                        nodesById={nodesById}
                        onSelect={onOpenFull}
                        relations={contextualRelations}
                      />
                    </section>
                  ) : null}
                </>
              ) : (
                <p className='text-sm leading-6 text-muted-foreground'>
                  No broader context links yet. Parents, support links, lateral relations, and
                  nearby branches will appear here.
                </p>
              )}
            </div>
          ) : null}

          {activeTab === 'source' ? (
            <section className='mx-auto grid w-full max-w-6xl gap-8 px-1 py-1 sm:px-2'>
              <div className='grid gap-2 border-b border-border/55 pb-6'>
                <span className='font-mono text-[10px] uppercase text-muted-foreground/65'>
                  Source file
                </span>
                <div className='flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1'>
                  {sourceHref ? (
                    <a
                      className='group inline-flex min-w-0 items-center gap-2 text-sm font-medium text-foreground transition-colors hover:text-sky-300'
                      href={sourceHref}
                      rel='noreferrer'
                      target='_blank'
                    >
                      <span className='min-w-0 break-all font-mono'>{node.sourcePath}</span>
                      <ExternalLink className='size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-sky-300' />
                    </a>
                  ) : (
                    <span className='min-w-0 break-all font-mono text-sm text-foreground'>
                      {sourceFilePath ?? 'Unknown source'}
                    </span>
                  )}
                  {sourceFilePath ? (
                    <button
                      type='button'
                      aria-label={
                        sourceFileCopied ? 'Source file path copied' : 'Copy source file path'
                      }
                      className='inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground/65 transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35'
                      title={sourceFileCopied ? 'Copied' : 'Copy source file path'}
                      onClick={() => {
                        void globalThis.navigator.clipboard.writeText(sourceFilePath).then(() => {
                          setSourceFileCopied(true);
                        });
                      }}
                    >
                      {sourceFileCopied ? (
                        <Check aria-hidden='true' className='size-3.5' />
                      ) : (
                        <Copy aria-hidden='true' className='size-3.5' />
                      )}
                    </button>
                  ) : null}
                  {node.sourceRepository ? (
                    <span className='font-mono text-xs text-muted-foreground/65'>
                      {node.sourceRepository}
                    </span>
                  ) : null}
                </div>
              </div>

              {sourceMetadata.primary.length > 0 || node.sourceRevision ? (
                <dl className='grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-12'>
                  {sourceMetadata.primary.map(item => (
                    <div
                      key={item.key}
                      className={cn(
                        'min-w-0',
                        normalizeMetadataKey(item.key) === 'title' && 'xl:col-span-4',
                        normalizeMetadataKey(item.key) === 'id' && 'xl:col-span-5',
                        !['title', 'id'].includes(normalizeMetadataKey(item.key)) &&
                          'xl:col-span-3',
                      )}
                    >
                      <dt className='font-mono text-[10px] uppercase text-muted-foreground/65'>
                        {item.label}
                      </dt>
                      <dd className='mt-1.5 min-w-0 break-words text-sm text-foreground/85'>
                        {Array.isArray(item.value) ? (
                          item.value.length > 0 ? (
                            <span className='flex flex-wrap gap-x-4 gap-y-2'>
                              {item.value.map((value, valueIndex) => (
                                <SourceMetadataValue
                                  key={`${item.key}-${value}-${valueIndex}`}
                                  nodesByPath={nodesByPath}
                                  nodesBySemanticId={nodesBySemanticId}
                                  onOpenFull={onOpenFull}
                                  value={value}
                                />
                              ))}
                            </span>
                          ) : (
                            'None'
                          )
                        ) : (
                          <SourceMetadataValue
                            nodesByPath={nodesByPath}
                            nodesBySemanticId={nodesBySemanticId}
                            onOpenFull={onOpenFull}
                            value={item.value}
                          />
                        )}
                      </dd>
                    </div>
                  ))}
                  {node.sourceRevision &&
                  !sourceMetadata.primary.some(
                    item => normalizeMetadataKey(item.key) === 'sourcecommit',
                  ) ? (
                    <div className='min-w-0 xl:col-span-3'>
                      <dt className='font-mono text-[10px] uppercase text-muted-foreground/65'>
                        Source Commit
                      </dt>
                      <dd
                        className='mt-1.5 truncate font-mono text-sm text-foreground/85'
                        title={node.sourceRevision}
                      >
                        {node.sourceRevisionKind === 'git'
                          ? node.sourceRevision.slice(0, 12)
                          : 'local workspace'}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}

              {sourceMetadata.remaining.length > 0 ? (
                <dl className='divide-y divide-border/45 border-y border-border/45'>
                  {sourceMetadata.remaining.map(item => (
                    <div
                      key={item.key}
                      className='grid min-w-0 gap-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6'
                    >
                      <dt className='font-mono text-[10px] uppercase text-muted-foreground/65'>
                        {item.label}
                      </dt>
                      <dd className='flex min-w-0 flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground'>
                        {Array.isArray(item.value) ? (
                          item.value.length > 0 ? (
                            item.value.map((value, valueIndex) => (
                              <SourceMetadataValue
                                key={`${item.key}-${value}-${valueIndex}`}
                                nodesByPath={nodesByPath}
                                nodesBySemanticId={nodesBySemanticId}
                                onOpenFull={onOpenFull}
                                value={value}
                              />
                            ))
                          ) : (
                            <span>None</span>
                          )
                        ) : (
                          <SourceMetadataValue
                            nodesByPath={nodesByPath}
                            nodesBySemanticId={nodesBySemanticId}
                            onOpenFull={onOpenFull}
                            value={item.value}
                          />
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              <ReleaseSourceSection releases={nodeReleases} />

              {parsedDocument.metadata.length === 0 && !node.sourcePath ? (
                <p className='text-sm text-muted-foreground'>No source metadata.</p>
              ) : null}
            </section>
          ) : null}
          </div>

          {contentScroll.isScrollable ? (
            <div
              aria-controls='full-detail-content-scroll'
              aria-label='Detail reading position'
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={Math.round(contentScroll.progress * 100)}
              className='pointer-events-none absolute bottom-6 right-6 top-6 w-px bg-muted-foreground/15'
              role='scrollbar'
            >
              <span
                aria-hidden='true'
                className='absolute left-1/2 w-[2px] -translate-x-1/2 rounded-full bg-[rgb(140,140,140)] shadow-[0_0_5px_rgb(140_140_140/0.12)] transition-[height] duration-200 motion-reduce:transition-none'
                style={{
                  height: `${Math.max(8, contentScroll.visibleRatio * 100)}%`,
                  top: `${contentScroll.progress * Math.max(0, 100 - Math.max(8, contentScroll.visibleRatio * 100))}%`,
                }}
              />
            </div>
          ) : null}
        </div>

        {childNodes.length > 0 ? (
          <nav
            aria-label='Child nodes'
            className='relative shrink-0 border-t border-border/70 bg-card/90 px-5 py-3 sm:px-8'
          >
            <ScrollableOverflow
              axis='horizontal'
              viewportClassName='scroll-smooth overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
              contentClassName='flex w-max min-w-full snap-x snap-mandatory justify-center gap-1.5'
            >
                  {childNodes.map(child => (
                    <a
                      key={child.id}
                      aria-label={`Child node: ${child.shortTitle}`}
                      className='group/child inline-flex max-w-[min(20rem,70vw)] shrink-0 snap-start items-center gap-2 rounded-full px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground focus-visible:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35'
                      href={getNodeHref(child.id)}
                      title={child.path ?? child.semanticId}
                      onClick={event => {
                        if (
                          event.button !== 0 ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        ) {
                          return;
                        }

                        event.preventDefault();
                        onOpenFull(child.id);
                      }}
                    >
                      <ArrowDown className='size-3.5 shrink-0 transition-transform group-hover/child:translate-y-0.5' />
                      <span className='shrink-0 font-mono text-[9px] uppercase text-muted-foreground/70'>
                        {child.kind}
                      </span>
                      <PlanTitle node={child} titleClassName='truncate font-medium' />
                    </a>
                  ))}
            </ScrollableOverflow>
          </nav>
        ) : null}
      </div>
    </div>
  );
};

type FullDetailSurfaceProps = Omit<
  Parameters<typeof FullDetailSurfaceContent>[0],
  'onAcceptProposal' | 'onDiscardProposal' | 'onProposalResolved' | 'outboundChange' | 'onPublishOutboundChange' | 'publicationError' | 'readyProposal' | 'readyProposalCount'
>;

const ConnectedFullDetailSurface = (props: FullDetailSurfaceProps) => {
  const proposalQuery = useGraphQuery(itemChangeProposalsQuery(props.node.id), {
    queryKey: ['AtlasItemChangeProposal', 'item-change-proposals', props.workspaceId, props.node.id],
  });
  const outboundChangeQuery = useGraphQuery(outboundChangesQuery(props.node.id), {
    queryKey: ['AtlasOutboundChange', 'outbound-changes', props.workspaceId, props.node.id],
  });
  const acceptProposal = useOperation(AtlasWorkspaceAgentClient.domain.acceptItemChangeProposal);
  const discardProposal = useOperation(AtlasWorkspaceAgentClient.domain.discardItemChangeProposal);
  const publishOutboundChange = useOperation(AtlasWorkspaceAgentClient.domain.publishOutboundChange);
  const [publicationError, setPublicationError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const readyProposal = proposalQuery.data?.[0];
  const outboundChange = outboundChangeQuery.data?.[0];

  return (
    <FullDetailSurfaceContent
      {...props}
      onProposalResolved={() => {
        void proposalQuery.refetch();
        void outboundChangeQuery.refetch();
      }}
      onAcceptProposal={readyProposal ? () => {
        void acceptProposal.executeAsync({
          workspace: atlasWorkspaceRef(props.workspaceId!),
          proposalId: readyProposal.id,
          expectedRevisionId: readyProposal.currentRevisionId,
        }).then(result => {
          if (result.ok) {
            void proposalQuery.refetch();
            void outboundChangeQuery.refetch();
          }
        });
      } : undefined}
      onDiscardProposal={readyProposal ? () => {
        void discardProposal.executeAsync({
          workspace: atlasWorkspaceRef(props.workspaceId!),
          proposalId: readyProposal.id,
          expectedRevisionId: readyProposal.currentRevisionId,
        }).then(result => {
          if (result.ok) void proposalQuery.refetch();
        });
      } : undefined}
      readyProposal={readyProposal}
      readyProposalCount={proposalQuery.data?.length ?? 0}
      outboundChange={outboundChange && isPublishing
        ? { ...outboundChange, status: 'publishing' }
        : outboundChange}
      publicationError={publicationError}
      onPublishOutboundChange={outboundChange ? () => {
        setPublicationError(null);
        setIsPublishing(true);
        void publishOutboundChange.executeAsync({
          workspace: atlasWorkspaceRef(props.workspaceId!),
          outboundChangeId: outboundChange.id,
        }).then(result => {
          if (!result.ok) {
            setPublicationError(result.message ?? 'Publication failed.');
          }
          void outboundChangeQuery.refetch();
        }).catch(cause => {
          setPublicationError(cause instanceof Error ? cause.message : 'Publication failed.');
          void outboundChangeQuery.refetch();
        }).finally(() => {
          setIsPublishing(false);
        });
      } : undefined}
    />
  );
};

export const FullDetailSurface = (props: FullDetailSurfaceProps) =>
  props.workspaceId && props.node.kind !== 'plan'
    ? <ConnectedFullDetailSurface {...props} />
    : <FullDetailSurfaceContent {...props} />;
