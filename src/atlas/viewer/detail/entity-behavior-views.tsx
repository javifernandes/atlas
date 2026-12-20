import { ArrowRight, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getEntityItemModel } from '@/atlas/model/item-kind';
import {
  buildEntityOperationAvailability,
  hasEntityBehavior,
} from '@/atlas/markdown/entity-model';
import {
  buildEntityStateGraph,
  buildEntityStateGraphLayout,
  type EntityStateGraphLayout,
} from '@/atlas/viewer/entity-state-graph';
import { cn } from '@/lib/classes';
import { IconButton, type Viewport } from '../explorer-presentation';
import {
  resolveAtlasReferenceNode,
  resolveMarkdownLinkNode,
  type MarkdownRenderContext,
} from '../markdown/markdown-references';

type TrackpadGestureEvent = Event & {
  clientX: number;
  clientY: number;
  scale: number;
};

const EntityStatechart = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const model = getEntityItemModel(node)?.entity;
  const graph = useMemo(() => (model ? buildEntityStateGraph(model) : null), [model]);
  const [layout, setLayout] = useState<EntityStateGraphLayout | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<Viewport>({ x: 24, y: 24, scale: 1 });
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const gestureRef = useRef<{
    anchorX: number;
    anchorY: number;
    viewport: Viewport;
  } | null>(null);
  const [viewport, setViewport] = useState(viewportRef.current);
  const [isPanning, setIsPanning] = useState(false);

  const applyViewport = useCallback((next: Viewport) => {
    viewportRef.current = next;
    setViewport(next);
  }, []);

  const fitStateGraph = useCallback(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    if (!canvas || !content || !layout) return;
    const padding = 36;
    const scale = Math.min(
      1,
      Math.max(
        0.42,
        Math.min(
          (canvas.clientWidth - padding * 2) / layout.width,
          (canvas.clientHeight - padding * 2) / layout.height,
        ),
      ),
    );
    applyViewport({
      scale,
      x: (canvas.clientWidth - layout.width * scale) / 2,
      y: (canvas.clientHeight - layout.height * scale) / 2,
    });
  }, [applyViewport, layout]);

  const zoomStateGraph = useCallback((delta: number, anchor?: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const current = viewportRef.current;
    const nextScale = Math.min(1.8, Math.max(0.42, current.scale + delta));
    const point = anchor ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    const ratio = nextScale / current.scale;
    applyViewport({
      scale: nextScale,
      x: point.x - (point.x - current.x) * ratio,
      y: point.y - (point.y - current.y) * ratio,
    });
  }, [applyViewport]);

  useEffect(() => {
    let active = true;
    if (!graph) return;
    void buildEntityStateGraphLayout(graph).then(next => {
      if (active) setLayout(next);
    });
    return () => {
      active = false;
    };
  }, [graph]);

  useLayoutEffect(() => {
    fitStateGraph();
  }, [fitStateGraph]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        zoomStateGraph(-event.deltaY * 0.003, {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
        return;
      }
      const current = viewportRef.current;
      applyViewport({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      });
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [applyViewport, layout, zoomStateGraph]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleGestureStart = (event: Event) => {
      const gesture = event as TrackpadGestureEvent;
      event.preventDefault();
      event.stopPropagation();
      const rect = canvas.getBoundingClientRect();
      gestureRef.current = {
        anchorX: Number.isFinite(gesture.clientX)
          ? gesture.clientX - rect.left
          : canvas.clientWidth / 2,
        anchorY: Number.isFinite(gesture.clientY)
          ? gesture.clientY - rect.top
          : canvas.clientHeight / 2,
        viewport: viewportRef.current,
      };
    };
    const handleGestureChange = (event: Event) => {
      const start = gestureRef.current;
      if (!start) return;
      const gesture = event as TrackpadGestureEvent;
      event.preventDefault();
      event.stopPropagation();
      const gestureScale = Number.isFinite(gesture.scale) && gesture.scale > 0 ? gesture.scale : 1;
      const nextScale = Math.min(1.8, Math.max(0.42, start.viewport.scale * gestureScale));
      const ratio = nextScale / start.viewport.scale;
      applyViewport({
        scale: nextScale,
        x: start.anchorX - (start.anchorX - start.viewport.x) * ratio,
        y: start.anchorY - (start.anchorY - start.viewport.y) * ratio,
      });
    };
    const handleGestureEnd = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      gestureRef.current = null;
    };

    canvas.addEventListener('gesturestart', handleGestureStart, { passive: false });
    canvas.addEventListener('gesturechange', handleGestureChange, { passive: false });
    canvas.addEventListener('gestureend', handleGestureEnd, { passive: false });
    return () => {
      canvas.removeEventListener('gesturestart', handleGestureStart);
      canvas.removeEventListener('gesturechange', handleGestureChange);
      canvas.removeEventListener('gestureend', handleGestureEnd);
    };
  }, [applyViewport, layout]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if ((event.target as HTMLElement).closest('[data-state-graph-controls], button')) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const current = viewportRef.current;
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: current.x,
      startY: current.y,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    applyViewport({
      ...viewportRef.current,
      x: drag.startX + event.clientX - drag.startClientX,
      y: drag.startY + event.clientY - drag.startClientY,
    });
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsPanning(false);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  if (node.kind !== 'entity' || !model || !hasEntityBehavior(model)) return null;

  return layout ? (
    <div
      ref={canvasRef}
      aria-label='Entity state graph'
      className={cn(
        'relative h-[min(30rem,60vh)] min-h-80 select-none overflow-hidden rounded-2xl border border-border/45 bg-[radial-gradient(circle_at_1px_1px,rgba(113,113,122,0.16)_1px,transparent_0)] [background-size:22px_22px] focus:outline-none',
        isPanning ? 'cursor-grabbing' : 'cursor-grab',
      )}
      role='region'
      style={{ overscrollBehavior: 'none', touchAction: 'none' }}
      tabIndex={0}
      onPointerCancel={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
    >
      <svg
        ref={contentRef}
        className='absolute left-0 top-0 block origin-top-left will-change-transform'
        height={layout.height}
        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})` }}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width={layout.width}
      >
        <defs>
          <marker id='entity-state-arrow' markerHeight='8' markerWidth='8' orient='auto' refX='7' refY='4'>
            <path className='fill-primary/70' d='M 0 0 L 8 4 L 0 8 z' />
          </marker>
        </defs>
        {layout.edges.map(edge => {
          const wikiReference = edge.operationReference?.match(/^\[\[([^\]|]+?)(?:\\?\|[^\]]+)?\]\]$/)?.[1];
          const target = edge.operationReference
            ? (resolveAtlasReferenceNode(
                wikiReference ?? edge.operationReference,
                context.nodesBySemanticId,
              ) ??
              resolveMarkdownLinkNode(
                node,
                edge.operationReference,
                context.nodesByPath,
                context.nodesBySemanticId,
              ))
            : null;
          const labelWidth = edge.label ? Math.max(72, edge.label.length * 6.5 + 12) : 0;

          return (
            <g key={edge.id}>
              <path
                className='fill-none stroke-primary/55'
                d={edge.path}
                markerEnd={edge.kind === 'fork-trunk' ? undefined : 'url(#entity-state-arrow)'}
                strokeWidth='1.5'
              />
              {edge.label && edge.labelX !== undefined && edge.labelY !== undefined ? (
                <foreignObject height='30' width={labelWidth} x={edge.labelX} y={edge.labelY}>
                  <button
                    className={cn(
                      'h-7 w-full truncate bg-transparent px-1 font-mono text-[10px] text-muted-foreground',
                      target
                        ? 'underline decoration-primary/35 decoration-dashed underline-offset-4 hover:text-primary hover:decoration-primary'
                        : 'cursor-default',
                    )}
                    title={edge.actor ? `${edge.label} · ${edge.actor}` : edge.label}
                    type='button'
                    onClick={() => {
                      if (target) context.onOpenFull(target.id);
                    }}
                  >
                    {edge.label}
                  </button>
                </foreignObject>
              ) : null}
            </g>
          );
        })}
        {layout.nodes.map(state =>
          state.kind === 'start' ? (
            <circle
              key={state.id}
              className='fill-primary/20 stroke-primary/75'
              cx={state.x + state.width / 2}
              cy={state.y + state.height / 2}
              r={state.width / 2 - 2}
              strokeWidth='2'
            />
          ) : (
            <g key={state.id}>
              <rect
                className={cn(
                  'fill-background/95 stroke-border',
                  state.stateKind === 'terminal' &&
                    'fill-emerald-500/[0.06] stroke-emerald-500/55',
                )}
                height={state.height}
                rx='14'
                width={state.width}
                x={state.x}
                y={state.y}
              />
              <text
                className='fill-muted-foreground font-mono text-[9px] uppercase tracking-[0.14em]'
                textAnchor='middle'
                x={state.x + state.width / 2}
                y={state.y + 20}
              >
                {state.stateKind}
              </text>
              <text
                className='fill-foreground text-sm font-semibold'
                textAnchor='middle'
                x={state.x + state.width / 2}
                y={state.y + 44}
              >
                {state.label}
              </text>
            </g>
          ),
        )}
      </svg>
      <div data-state-graph-controls className='absolute right-3 top-3 flex items-center gap-0.5'>
        <IconButton bare label='Zoom out entity state graph' onClick={() => zoomStateGraph(-0.2)}>
          <Minus className='size-4' />
        </IconButton>
        <IconButton bare label='Fit entity state graph' onClick={fitStateGraph}>
          <RotateCcw className='size-4' />
        </IconButton>
        <IconButton bare label='Zoom in entity state graph' onClick={() => zoomStateGraph(0.2)}>
          <Plus className='size-4' />
        </IconButton>
      </div>
    </div>
  ) : (
    <div className='h-64 animate-pulse rounded-2xl border border-border/35 bg-muted/10' />
  );
};

const EntityOperationAvailabilityView = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const model = getEntityItemModel(node)?.entity;

  if (node.kind !== 'entity' || !model || model.operations.length === 0) return null;

  const availability = buildEntityOperationAvailability(model);

  return (
    <section
      aria-label='Operation availability'
      className='overflow-hidden rounded-xl bg-muted/[0.08]'
    >
      <div className='hidden grid-cols-[minmax(7rem,0.8fr)_minmax(7rem,0.8fr)_minmax(12rem,1.6fr)] gap-4 border-b border-border/50 px-4 pb-3 pt-3 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground/75 sm:grid'>
        <span>State</span>
        <span>Actor</span>
        <span>Available operations</span>
      </div>
      <div>
        {availability.map((row, rowIndex) => (
          <div
            key={`${row.state}-${row.actor}`}
            className={cn(
              'relative grid grid-cols-1 gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(7rem,0.8fr)_minmax(7rem,0.8fr)_minmax(12rem,1.6fr)] sm:gap-4',
              rowIndex > 0 &&
                'before:absolute before:left-4 before:right-4 before:top-0 before:h-px before:bg-border/25',
            )}
          >
            <span className='font-medium text-foreground'>{row.state}</span>
            <span className='text-muted-foreground'>{row.actor}</span>
            <span className='flex min-w-0 flex-wrap gap-2'>
              {row.operations.length > 0 ? (
                row.operations.map(operation => {
                  const target = operation.reference
                    ? resolveMarkdownLinkNode(
                        node,
                        operation.reference,
                        context.nodesByPath,
                        context.nodesBySemanticId,
                      )
                    : null;
                  const label = (
                    <>
                      <span>{operation.name}</span>
                      {target ? <ArrowRight aria-hidden='true' className='size-3' /> : null}
                    </>
                  );

                  return target ? (
                    <button
                      key={`${row.state}-${row.actor}-${operation.name}`}
                      type='button'
                      className='inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/[0.06] px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/55 hover:bg-primary/[0.11]'
                      title={operation.appliesWhen}
                      onClick={() => context.onOpenFull(target.id)}
                    >
                      {label}
                    </button>
                  ) : (
                    <span
                      key={`${row.state}-${row.actor}-${operation.name}`}
                      className='inline-flex items-center rounded-full border border-border/65 px-2.5 py-1 text-xs text-foreground'
                      title={operation.appliesWhen}
                    >
                      {label}
                    </span>
                  );
                })
              ) : (
                <span className='text-muted-foreground/60'>None</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
};

export const EntityBehaviorViews = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const model = getEntityItemModel(node)?.entity;
  const [activeView, setActiveView] = useState<'availability' | 'flow'>('flow');

  if (node.kind !== 'entity' || !model || !hasEntityBehavior(model)) return null;

  const hasFlow = model.states.length > 0;
  const hasAvailability = model.operations.length > 0;
  const visibleView = activeView === 'flow' && !hasFlow ? 'availability' : activeView;

  return (
    <section aria-label='Entity behavior' className='my-6'>
      {hasFlow && hasAvailability ? (
        <div
          aria-label='Behavior view'
          className='mb-4 inline-flex rounded-lg border border-border/55 bg-muted/20 p-1'
          role='tablist'
        >
          {(['flow', 'availability'] as const).map(view => (
            <button
              key={view}
              aria-controls={`entity-behavior-${view}`}
              aria-selected={visibleView === view}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                visibleView === view
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              role='tab'
              type='button'
              onClick={() => setActiveView(view)}
            >
              {view === 'flow' ? 'Flow' : 'Availability'}
            </button>
          ))}
        </div>
      ) : null}

      <div
        id={`entity-behavior-${visibleView}`}
        aria-label={visibleView === 'flow' ? 'State flow' : 'Operation availability'}
        role='tabpanel'
      >
        {visibleView === 'flow' ? (
          <EntityStatechart context={context} />
        ) : (
          <EntityOperationAvailabilityView context={context} />
        )}
      </div>
    </section>
  );
};
