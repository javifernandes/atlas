import { ArrowRight } from 'lucide-react';
import {
  useEffect,
  useMemo,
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
import {
  resolveAtlasReferenceNode,
  resolveMarkdownLinkNode,
  type MarkdownRenderContext,
} from '../markdown/markdown-references';

const EntityStatechart = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const model = getEntityItemModel(node)?.entity;
  const graph = useMemo(() => (model ? buildEntityStateGraph(model) : null), [model]);
  const [layout, setLayout] = useState<EntityStateGraphLayout | null>(null);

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

  if (node.kind !== 'entity' || !model || !hasEntityBehavior(model)) return null;

  return layout ? (
    <div className='overflow-x-auto rounded-2xl border border-border/45 bg-gradient-to-br from-primary/[0.025] via-background/25 to-background/10 p-3'>
      <svg
        aria-label='Entity state graph'
        className='mx-auto block min-w-[36rem]'
        height={layout.height}
        role='img'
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
