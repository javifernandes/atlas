import {
  ArrowLeft,
  Maximize2,
  X,
} from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { getItemKindPresentation } from '@/atlas/viewer/item-kind-presentations';
import { cn } from '@/lib/classes';
import { type SemanticSignal } from '../markdown/semantic-signals';
import {
  extractMarkdownSections,
  getMarkdownSectionGroups,
  parseMarkdownDocument,
} from '../markdown/markdown-document';
import {
  RelationList,
  mergeDrawerRelations,
} from '../detail/detail-relations';
import {
  EvolutionEntryList,
  getEvolutionEntries,
} from '../detail/detail-evolution';
import { ItemKindOverview } from '../detail/item-kind-overview';
import { ItemChangeProposalControl } from '../detail/plan-agent-control';
import {
  IconButton,
  statusDotClassName,
} from '../explorer-presentation';
import {
  labelFromAtlasReference,
  resolveAtlasReferenceNode,
  type MarkdownRenderContext,
} from '../markdown/markdown-references';
import {
  renderMarkdownBody,
  ShapeContentSummary,
} from '../markdown/render-markdown';
import { SemanticSignalList } from '../markdown/semantic-signal-list';

const ExemplarList = ({
  exemplars,
  nodesBySemanticId,
  onSelect,
}: {
  exemplars: string[];
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onSelect: (nodeId: string) => void;
}) => (
  <div className='flex flex-wrap gap-2'>
    {exemplars.map(exemplar => {
      const target = resolveAtlasReferenceNode(exemplar, nodesBySemanticId);
      const label = target?.shortTitle ?? target?.title ?? labelFromAtlasReference(exemplar);

      return target ? (
        <button
          key={exemplar}
          type='button'
          className='inline-flex max-w-full items-center rounded-md border border-sky-300/30 bg-sky-300/10 px-2.5 py-1 text-left text-xs font-medium text-sky-300 transition-colors hover:border-sky-300/60 hover:bg-sky-300/15 hover:text-sky-200'
          title={target.semanticId ?? target.path}
          onClick={() => onSelect(target.id)}
        >
          <span className='truncate'>{label}</span>
        </button>
      ) : (
        <span
          key={exemplar}
          className='inline-flex max-w-full items-center rounded-md border border-dashed border-border/80 bg-background/45 px-2.5 py-1 text-xs text-muted-foreground'
          title={exemplar}
        >
          <span className='truncate'>{label}</span>
        </span>
      );
    })}
  </div>
);

type InspectorView = 'description' | 'evolution' | 'context';

const inspectorViews: InspectorView[] = ['description', 'evolution', 'context'];

const getDefaultInspectorWidth = () => Math.min(globalThis.innerWidth * 0.48, 780);

const clampInspectorWidth = (width: number) =>
  Math.min(
    Math.max(width, getDefaultInspectorWidth()),
    Math.min(globalThis.innerWidth * 0.72, 1_080),
  );

const getInspectorSnap = (width: number) => {
  const snaps = [
    { label: 'Inspect', width: getDefaultInspectorWidth() },
    { label: 'Read', width: Math.min(globalThis.innerWidth * 0.62, 980) },
  ];

  return snaps.find(snap => Math.abs(snap.width - width) <= 32) ?? null;
};

export const SelectionPanel = ({
  incoming,
  node,
  nodesById,
  nodesByPath,
  nodesBySemanticId,
  onClose,
  onOpenFull,
  onSelect,
  outgoing,
  semanticSignals,
  workspaceId,
  workspaceSlug,
}: {
  incoming: PlanWorkstreamEdge[];
  node: PlanWorkstreamNode;
  nodesById: Map<string, PlanWorkstreamNode>;
  nodesByPath: Map<string, PlanWorkstreamNode>;
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onClose: () => void;
  onOpenFull: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
  outgoing: PlanWorkstreamEdge[];
  semanticSignals: SemanticSignal[];
  workspaceId?: string;
  workspaceSlug?: string;
}) => {
  const panelRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pendingNavigationIdRef = useRef<string | null>(null);
  const previousNodeIdRef = useRef(node.id);
  const resizeStartRef = useRef<{ pointerX: number; width: number } | null>(null);
  const [activeView, setActiveView] = useState<InspectorView>('description');
  const [navigationHistoryIds, setNavigationHistoryIds] = useState<string[]>([]);
  const [panelWidth, setPanelWidth] = useState<number>();
  const [isResizing, setIsResizing] = useState(false);
  const [pendingSnap, setPendingSnap] = useState<{ label: string; width: number } | null>(null);
  const { hierarchy, relations } = mergeDrawerRelations(node.id, incoming, outgoing);
  const documentBody = useMemo(() => parseMarkdownDocument(node).body, [node]);
  const sectionGroups = useMemo(
    () => getMarkdownSectionGroups(extractMarkdownSections(documentBody), node),
    [documentBody, node],
  );
  const itemPresentation = getItemKindPresentation(node.kind);
  const rendersMarkdown = itemPresentation.detail?.renderMarkdown !== false;
  const usesDedicatedOverview = itemPresentation.detail?.overview === 'interaction-details';
  const showsDescriptionSections = rendersMarkdown && sectionGroups.length > 0;
  const navigateInInspector = useCallback((nodeId: string) => {
    if (nodeId === node.id) return;
    pendingNavigationIdRef.current = nodeId;
    setNavigationHistoryIds(history => [...history, node.id]);
    onSelect(nodeId);
  }, [node.id, onSelect]);
  const markdownContext = useMemo<MarkdownRenderContext>(
    () => ({
      nodesById,
      nodesByPath,
      nodesBySemanticId,
      onOpenFull: navigateInInspector,
      sourceNode: node,
      workspaceSlug,
    }),
    [navigateInInspector, node, nodesById, nodesByPath, nodesBySemanticId, workspaceSlug],
  );
  const futureSignals = semanticSignals.filter(
    signal => signal.kind === 'future' || signal.kind === 'question',
  );
  const tensionSignals = semanticSignals.filter(signal => signal.kind === 'tension');
  const evolutionSignals = semanticSignals.filter(
    signal => signal.kind === 'decision' || signal.kind === 'evidence',
  );
  const evolutionEntries = useMemo(
    () => getEvolutionEntries(node.id, [...incoming, ...outgoing], nodesById),
    [incoming, node.id, nodesById, outgoing],
  );
  const pastEntries = evolutionEntries.filter(entry => entry.stage === 'past');
  const currentEntries = evolutionEntries.filter(entry => entry.stage === 'now');
  const nextEntries = evolutionEntries.filter(entry => entry.node.statusGroup === 'next');
  const laterEntries = evolutionEntries.filter(
    entry => entry.stage === 'future' && !nextEntries.includes(entry),
  );
  const scrollToSection = (sectionId: string) => {
    const selector = `[id="${globalThis.CSS?.escape?.(sectionId) ?? sectionId}"]`;
    contentRef.current?.querySelector<HTMLElement>(selector)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  useEffect(() => {
    setActiveView('description');
    const previousNodeId = previousNodeIdRef.current;
    previousNodeIdRef.current = node.id;

    if (pendingNavigationIdRef.current === node.id) {
      pendingNavigationIdRef.current = null;
    } else if (previousNodeId !== node.id) {
      setNavigationHistoryIds(history => [...history, previousNodeId]);
    }
  }, [node.id]);

  const navigateBack = () => {
    const previousNodeId = navigationHistoryIds.at(-1);
    if (!previousNodeId) return;

    pendingNavigationIdRef.current = previousNodeId;
    setNavigationHistoryIds(history => history.slice(0, -1));
    onSelect(previousNodeId);
  };
  const handleResizeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    const width = panelRef.current?.getBoundingClientRect().width;
    if (!width) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    resizeStartRef.current = { pointerX: event.clientX, width };
    setPanelWidth(width);
    setIsResizing(true);
  };
  const handleResizeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start) return;

    const width = clampInspectorWidth(start.width + start.pointerX - event.clientX);
    setPanelWidth(width);
    setPendingSnap(getInspectorSnap(width));
  };
  const handleResizeEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeStartRef.current) return;

    event.currentTarget.releasePointerCapture?.(event.pointerId);
    resizeStartRef.current = null;
    setIsResizing(false);
    if (pendingSnap) setPanelWidth(pendingSnap.width);
    setPendingSnap(null);
  };

  return (
    <aside
      ref={panelRef}
      aria-label={`${node.shortTitle} inspector`}
      className={cn(
        'pointer-events-auto absolute bottom-4 right-4 top-20 z-50 w-[min(48vw,780px)] min-w-[min(48vw,780px)] overflow-visible rounded-xl border border-border/60 bg-card/95 shadow-2xl backdrop-blur-xl max-lg:bottom-3 max-lg:left-3 max-lg:right-3 max-lg:top-auto max-lg:h-[min(58vh,600px)] max-lg:w-auto max-lg:min-w-0',
        !isResizing && 'transition-[width] duration-300 ease-out motion-reduce:transition-none',
      )}
      style={panelWidth ? { width: panelWidth } : undefined}
    >
      <div
        role='separator'
        aria-label='Resize inspector'
        aria-orientation='vertical'
        tabIndex={0}
        className='group absolute inset-y-3 left-0 z-[70] w-3 -translate-x-1/2 cursor-ew-resize touch-none outline-none'
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const currentWidth = panelRef.current?.getBoundingClientRect().width || 780;
          setPanelWidth(clampInspectorWidth(currentWidth + (event.key === 'ArrowLeft' ? 40 : -40)));
        }}
        onPointerCancel={handleResizeEnd}
        onPointerDown={handleResizeStart}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
      >
        <span className='absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-primary/0 transition-colors group-hover:bg-primary/45 group-focus:bg-primary/60' />
      </div>
      {pendingSnap ? (
        <div className='pointer-events-none absolute left-0 top-1/2 z-[80] -translate-x-[calc(100%+0.75rem)] -translate-y-1/2 rounded-full border border-primary/25 bg-background/90 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wide text-primary shadow-lg backdrop-blur'>
          {pendingSnap.label}
        </div>
      ) : null}

      <div className='flex h-full flex-col overflow-hidden rounded-[inherit]'>
        <div className='relative flex items-start gap-3 px-5 pb-3 pt-4'>
          <div className='flex min-w-0 max-w-[46%] flex-1 items-start gap-1'>
            <IconButton
              bare
              disabled={navigationHistoryIds.length === 0}
              label='Back in inspector'
              onClick={navigateBack}
            >
              <ArrowLeft className='size-[1.15rem]' strokeWidth={1.75} />
            </IconButton>
            <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className={cn('size-2 rounded-full', statusDotClassName(node.statusGroup))} />
              <span className='font-mono text-xs uppercase text-muted-foreground'>{node.kind}</span>
              <span className='font-mono text-xs text-muted-foreground'>{node.status}</span>
            </div>
            <h2 className='mt-1.5 line-clamp-2 text-lg font-semibold leading-tight'>
              <PlanTitle node={node} titleClassName='line-clamp-2' />
            </h2>
            </div>
          </div>

          <nav
            aria-label='Inspector views'
            className='absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'
          >
            <div className='inline-flex items-center rounded-full bg-background/25 p-0.5'>
              {inspectorViews.map(view => (
                <button
                  key={view}
                  type='button'
                  aria-current={activeView === view ? 'page' : undefined}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-[11px] font-medium capitalize transition-colors',
                    activeView === view
                      ? 'bg-muted/70 text-foreground shadow-sm'
                      : 'text-muted-foreground/75 hover:text-foreground',
                  )}
                  onClick={() => setActiveView(view)}
                >
                  {view}
                </button>
              ))}
            </div>
          </nav>

          <div className='ml-auto flex shrink-0 items-center gap-1'>
            {node.kind !== 'plan' && workspaceId ? (
              <ItemChangeProposalControl
                itemId={node.id}
                onReviewProposal={() => onOpenFull(node.id)}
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
                selectionRootRef={contentRef}
                workspaceId={workspaceId}
              />
            ) : null}
            <IconButton bare label='Open full detail' onClick={() => onOpenFull(node.id)}>
              <Maximize2 className='size-[1.05rem]' strokeWidth={1.75} />
            </IconButton>
            <IconButton bare label='Clear selection' onClick={onClose}>
              <X className='size-[1.15rem]' strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>

        <div
          className={cn(
            'grid min-h-0 flex-1 max-md:grid-cols-1',
            activeView === 'description' && showsDescriptionSections
              ? 'grid-cols-[minmax(0,1fr)_8.5rem]'
              : 'grid-cols-1',
          )}
        >
          <div
            ref={contentRef}
            className={cn(
              'min-h-0 overflow-y-auto',
              activeView === 'description' && usesDedicatedOverview
                ? 'p-0'
                : 'px-8 pb-8 pt-3 max-sm:px-5',
            )}
          >
            {activeView === 'description' ? (
              <div className={cn(usesDedicatedOverview && 'h-full min-h-0')}>
                <ItemKindOverview context={markdownContext} />
                {rendersMarkdown ? (
                  documentBody.trim() ? (
                    <article className='grid min-w-0 gap-5 overflow-hidden break-words [&>*]:min-w-0 [&>*]:max-w-full'>
                      {renderMarkdownBody(documentBody, markdownContext)}
                    </article>
                  ) : node.summary ? (
                    <ShapeContentSummary
                      className='max-w-[76ch] text-[15px] leading-7'
                      context={markdownContext}
                      text={node.summary}
                    />
                  ) : null
                ) : null}
              </div>
            ) : null}

            {activeView === 'evolution' ? (
              <div className='grid gap-6'>
                {pastEntries.length > 0 ? (
                  <div className='grid gap-2'>
                    <h3 className='font-mono text-xs uppercase text-muted-foreground'>Past</h3>
                    <EvolutionEntryList
                      entries={pastEntries}
                      markdownContext={markdownContext}
                      onOpenFull={navigateInInspector}
                    />
                  </div>
                ) : null}

                {currentEntries.length > 0 || tensionSignals.length > 0 ? (
                  <div className='grid gap-2'>
                    <h3 className='font-mono text-xs uppercase text-muted-foreground'>Now</h3>
                    <EvolutionEntryList
                      entries={currentEntries}
                      markdownContext={markdownContext}
                      onOpenFull={navigateInInspector}
                    />
                    <SemanticSignalList
                      markdownContext={markdownContext}
                      nodesById={nodesById}
                      onOpenFull={navigateInInspector}
                      showKind={false}
                      signals={tensionSignals}
                    />
                  </div>
                ) : null}

                {nextEntries.length > 0 ? (
                  <div className='grid gap-2'>
                    <h3 className='font-mono text-xs uppercase text-muted-foreground'>Next</h3>
                    <EvolutionEntryList
                      entries={nextEntries}
                      markdownContext={markdownContext}
                      onOpenFull={navigateInInspector}
                    />
                  </div>
                ) : null}

                {laterEntries.length > 0 || futureSignals.length > 0 ? (
                  <div className='grid gap-2'>
                    <h3 className='font-mono text-xs uppercase text-muted-foreground'>Later</h3>
                    <EvolutionEntryList
                      entries={laterEntries}
                      markdownContext={markdownContext}
                      onOpenFull={navigateInInspector}
                    />
                    <SemanticSignalList
                      markdownContext={markdownContext}
                      nodesById={nodesById}
                      onOpenFull={navigateInInspector}
                      showKind={false}
                      signals={futureSignals}
                    />
                  </div>
                ) : null}

              {evolutionSignals.length > 0 ? (
                <div className='grid gap-2'>
                  <h3 className='font-mono text-xs uppercase text-muted-foreground'>Evolution</h3>
                  <SemanticSignalList
                    markdownContext={markdownContext}
                    nodesById={nodesById}
                    onOpenFull={navigateInInspector}
                    signals={evolutionSignals}
                  />
                </div>
              ) : null}

                {evolutionEntries.length === 0 &&
                futureSignals.length === 0 &&
                tensionSignals.length === 0 &&
                evolutionSignals.length === 0 ? (
                  <p className='text-sm leading-6 text-muted-foreground'>
                    No local evolution has been recorded for this item yet.
                  </p>
                ) : null}
              </div>
            ) : null}

            {activeView === 'context' ? (
              <div className='grid gap-6'>
              {node.exemplars?.length ? (
                <div className='grid gap-2'>
                  <h3 className='font-mono text-xs uppercase text-muted-foreground'>Examples</h3>
                  <ExemplarList
                    exemplars={node.exemplars}
                    nodesBySemanticId={nodesBySemanticId}
                    onSelect={navigateInInspector}
                  />
                </div>
              ) : null}

              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Structure</h3>
                <RelationList nodesById={nodesById} onSelect={navigateInInspector} relations={hierarchy} />
              </div>
              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Relations</h3>
                <RelationList nodesById={nodesById} onSelect={navigateInInspector} relations={relations} />
              </div>
              </div>
            ) : null}
          </div>

          {activeView === 'description' && showsDescriptionSections ? (
            <nav
              aria-label='Description sections'
              className='min-h-0 overflow-y-auto px-2 pb-5 pt-3 max-md:hidden'
            >
              <ol className='grid gap-1 border-l border-border/40 pl-2'>
                {sectionGroups.map(group => (
                  <li key={group.root.id} className='min-w-0'>
                    <button
                      type='button'
                      className='block w-full truncate rounded-r-md px-2.5 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/65 hover:text-foreground'
                      title={group.root.label}
                      onClick={() => scrollToSection(group.root.id)}
                    >
                      {group.root.label}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
        </div>
      </div>
    </aside>
  );
};
