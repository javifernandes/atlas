import {
  Minus,
  Plus,
} from 'lucide-react';
import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useRef,
} from 'react';
import type {
  PlanRelationKind,
  PlanStatusGroup,
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { getItemKindPresentation } from '@/atlas/viewer/item-kind-presentations';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import {
  getNodeStatusLabel,
  statusDotClassName,
  type Viewport,
} from '../explorer-presentation';
import {
  getGraphLayout,
  getNodeFocusLevel,
  type NodeFocusLevel,
  type PositionedNode,
  type RenderedPlanWorkstreamEdge,
} from './map-graph';

const relationStyle: Record<PlanRelationKind, string> = {
  candidate: 'stroke-amber-400',
  contains: 'stroke-zinc-300',
  'type-of': 'stroke-cyan-400',
  'follow-up': 'stroke-emerald-400',
  related: 'stroke-sky-400',
  'shaped-by': 'stroke-fuchsia-400',
  supports: 'stroke-indigo-400',
  advances: 'stroke-rose-400',
};

const statusAccentClassName = (statusGroup: PlanStatusGroup) => {
  switch (statusGroup) {
    case 'current':
      return 'border-l-emerald-500';
    case 'next':
      return 'border-l-sky-500';
    case 'research':
      return 'border-l-violet-500';
    case 'backlog':
      return 'border-l-amber-500';
    case 'done':
      return 'border-l-zinc-300';
    case 'unmaterialized':
      return 'border-l-zinc-400';
  }
};

const hasEdgeNavigationHint = (kind: PlanRelationKind) =>
  kind === 'follow-up' ||
  kind === 'related' ||
  kind === 'shaped-by' ||
  kind === 'supports' ||
  kind === 'advances' ||
  kind === 'type-of';

const nodeClassName = (node: PlanWorkstreamNode, selected: boolean, focusLevel: NodeFocusLevel) => {
  const { visualRole } = getItemKindPresentation(node.kind);

  return cn(
    'group relative z-10 rounded-md border border-l-4 bg-card/95 px-3 py-2 text-left shadow-[0_2px_12px_rgba(15,23,42,0.08)] backdrop-blur-sm transition-[border-color,box-shadow,opacity,filter] hover:border-primary/50',
    statusAccentClassName(node.statusGroup),
    node.kind === 'candidate' && 'border-dashed bg-muted/45',
    visualRole === 'container' && node.kind !== 'root' && 'bg-background/95',
    visualRole === 'shape' && 'bg-card/90',
    visualRole === 'supporting' && 'bg-muted/60',
    node.kind === 'plan' && 'border-dashed bg-primary/5',
    node.kind === 'root' && 'border-l-foreground bg-foreground text-background',
    selected && 'border-primary ring-2 ring-primary/20',
    focusLevel === 'context' && 'opacity-70',
    focusLevel === 'distant' && 'opacity-[0.16] grayscale',
  );
};

const nodeShieldClassName = (node: PlanWorkstreamNode) => {
  const { visualRole } = getItemKindPresentation(node.kind);

  return cn(
    'pointer-events-none absolute inset-0 rounded-md shadow-[0_2px_12px_rgba(15,23,42,0.08)]',
    node.kind === 'root'
      ? 'bg-foreground'
      : visualRole === 'container'
        ? 'bg-background'
        : visualRole === 'supporting' || visualRole === 'temporal'
          ? 'bg-muted'
          : 'bg-card',
  );
};

const edgePath = (from: PositionedNode, to: PositionedNode) => {
  const startX = from.x + from.width;
  const startY = from.y + from.height / 2;
  const endX = to.x;
  const endY = to.y + to.height / 2;
  const midX = startX + Math.max(48, (endX - startX) / 2);

  return `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
};

const getDirectionalNode = (
  nodes: PositionedNode[],
  currentNodeId: string,
  direction: 'left' | 'right' | 'up' | 'down',
) => {
  const current = nodes.find(node => node.id === currentNodeId);

  if (!current) {
    return null;
  }

  const horizontal = direction === 'left' || direction === 'right';
  const candidates = nodes.filter(node => {
    if (node.id === current.id) {
      return false;
    }

    if (direction === 'left') return node.x < current.x;
    if (direction === 'right') return node.x > current.x;
    if (direction === 'up') return node.x === current.x && node.y < current.y;
    return node.x === current.x && node.y > current.y;
  });

  return candidates.toSorted((first, second) => {
    const firstPrimary = horizontal
      ? Math.abs(first.x - current.x)
      : Math.abs(first.y - current.y);
    const secondPrimary = horizontal
      ? Math.abs(second.x - current.x)
      : Math.abs(second.y - current.y);
    const firstSecondary = horizontal
      ? Math.abs(first.y - current.y)
      : Math.abs(first.x - current.x);
    const secondSecondary = horizontal
      ? Math.abs(second.y - current.y)
      : Math.abs(second.x - current.x);

    return firstPrimary - secondPrimary || firstSecondary - secondSecondary;
  })[0] ?? null;
};

const BranchSproutToggle = ({
  directChildCount,
  expanded,
  focusLevel,
  nodeId,
  onToggle,
  totalDescendantCount,
}: {
  directChildCount: number;
  expanded: boolean;
  focusLevel: NodeFocusLevel;
  nodeId: string;
  onToggle: () => void;
  totalDescendantCount: number;
}) => {
  if (directChildCount === 0) {
    return null;
  }

  if (expanded) {
    return (
      <button
        type='button'
        aria-label='Collapse branch'
        aria-expanded={expanded}
        data-collapse-toggle
        data-collapse-node-id={nodeId}
        title='Collapse branch'
        className={cn(
          'absolute left-[220px] top-1/2 z-30 grid size-5 -translate-y-1/2 place-items-center rounded-full border border-primary/45 bg-background/85 text-muted-foreground shadow-sm backdrop-blur-sm transition-[opacity,transform,border-color,color] hover:scale-110 hover:border-primary/70 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/35',
          focusLevel === 'context' && 'opacity-70',
          focusLevel === 'distant' && 'opacity-25 grayscale',
        )}
        onClick={event => {
          event.preventDefault();
          event.stopPropagation();

          if (event.detail === 0) {
            onToggle();
          }
        }}
      >
        <Minus className='size-3' />
      </button>
    );
  }

  return (
    <button
      type='button'
      aria-label={`Expand branch: ${directChildCount} direct ${directChildCount === 1 ? 'child' : 'children'}, ${totalDescendantCount} total ${totalDescendantCount === 1 ? 'descendant' : 'descendants'}`}
      aria-expanded={expanded}
      data-collapse-toggle
      data-collapse-node-id={nodeId}
      title={`${directChildCount} direct ${directChildCount === 1 ? 'child' : 'children'} / ${totalDescendantCount} total ${totalDescendantCount === 1 ? 'descendant' : 'descendants'}`}
      className={cn(
        'absolute left-[220px] top-1/2 z-30 flex w-max -translate-y-1/2 items-center gap-1 rounded-full px-0.5 py-0.5 text-muted-foreground transition-[opacity,transform,color] hover:scale-110 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/35',
        focusLevel === 'context' && 'opacity-70',
        focusLevel === 'distant' && 'opacity-25 grayscale',
      )}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();

        if (event.detail === 0) {
          onToggle();
        }
      }}
    >
      <span className='grid size-5 place-items-center rounded-full border border-primary/45 bg-background/85 shadow-sm backdrop-blur-sm'>
        <Plus className='size-3.5' />
      </span>
      <span
        aria-hidden='true'
        className='whitespace-nowrap rounded-full bg-background/75 px-1.5 py-0.5 font-mono text-[10px] leading-none shadow-sm backdrop-blur-sm'
      >
        {directChildCount} / {totalDescendantCount}
      </span>
    </button>
  );
};

const NodeCard = ({
  focusLevel,
  node,
  onDoubleClick,
  onKeyDown,
  onSelect,
  selected,
  setElement,
  tabbable,
}: {
  focusLevel: NodeFocusLevel;
  node: PlanWorkstreamNode;
  onDoubleClick: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  onSelect: () => void;
  selected: boolean;
  setElement: (element: HTMLDivElement | null) => void;
  tabbable: boolean;
}) => (
  <div
    ref={setElement}
    role='button'
    tabIndex={tabbable ? 0 : -1}
    aria-label={node.shortTitle}
    aria-keyshortcuts='ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space'
    data-node-id={node.id}
    className={nodeClassName(node, selected, focusLevel)}
    onDoubleClick={event => {
      event.stopPropagation();
      onDoubleClick();
    }}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect();
        return;
      }

      onKeyDown(event);
    }}
    style={{ height: 70, touchAction: 'none', width: 228 }}
  >
    <div className='flex items-center justify-between gap-2'>
      <span
        className={cn(
          'truncate font-mono text-[10px] uppercase text-muted-foreground',
          node.kind === 'root' && 'text-background/70',
        )}
      >
        {node.kind}
      </span>
      <span
        className={cn(
          'flex items-center gap-1.5 text-[11px] text-muted-foreground',
          node.kind === 'root' && 'text-background/70',
        )}
      >
        <span className={cn('size-1.5 rounded-full', statusDotClassName(node.statusGroup))} />
        {getNodeStatusLabel(node)}
      </span>
    </div>
    <PlanTitle
      className='mt-1.5 text-sm font-medium leading-snug'
      node={node}
      titleClassName='line-clamp-2'
    />
  </div>
);

export const AtlasMapCanvas = ({
  canvasRef,
  isPanning,
  handleCanvasPointerEnd,
  handleCanvasPointerDown,
  handleCanvasPointerMove,
  graph,
  viewport,
  renderedEdges,
  nodeFocusLevels,
  edgeHover,
  showEdgeHint,
  scheduleEdgeHintHide,
  selectedNode,
  sproutingNodeDelays,
  expandableBranchStatsByParent,
  setHoveredNodeId,
  openFullNode,
  selectNode,
  autoFocusEnabled,
  expandedNodeIds,
  toggleExpandedNode,
}: {
  canvasRef: React.RefObject<HTMLDivElement>;
  isPanning: boolean;
  handleCanvasPointerEnd: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleCanvasPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleCanvasPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  graph: ReturnType<typeof getGraphLayout>;
  viewport: Viewport;
  renderedEdges: RenderedPlanWorkstreamEdge[];
  nodeFocusLevels: Map<string, NodeFocusLevel> | null;
  edgeHover: PlanWorkstreamEdge | null;
  showEdgeHint: (edgeId: string, event: ReactPointerEvent<SVGPathElement>) => void;
  scheduleEdgeHintHide: () => void;
  selectedNode: PlanWorkstreamNode | null;
  sproutingNodeDelays: Map<string, number>;
  expandableBranchStatsByParent: Map<string, { directChildCount: number; totalDescendantCount: number }>;
  setHoveredNodeId: (nodeId: string | null) => void;
  openFullNode: (nodeId: string) => void;
  selectNode: (nodeId: string, options: { focus: boolean }) => void;
  autoFocusEnabled: boolean;
  expandedNodeIds: Set<string>;
  toggleExpandedNode: (nodeId: string) => void;
}) => {
  const nodeElementsRef = useRef(new Map<string, HTMLDivElement>());
  const firstNodeId = graph.nodes.toSorted((first, second) => first.x - second.x || first.y - second.y)[0]?.id;
  const tabbableNodeId = selectedNode?.id ?? firstNodeId;

  const focusNode = (nodeId: string) => {
    selectNode(nodeId, { focus: autoFocusEnabled });
    requestAnimationFrame(() => nodeElementsRef.current.get(nodeId)?.focus());
  };

  const handleNodeKeyDown = (
    node: PositionedNode,
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const branchStats = expandableBranchStatsByParent.get(node.id);
    const hasChildren = (branchStats?.directChildCount ?? 0) > 0;

    if (event.key === 'ArrowRight' && hasChildren && !expandedNodeIds.has(node.id)) {
      toggleExpandedNode(node.id);
      return;
    }

    if (event.key === 'ArrowLeft' && hasChildren && expandedNodeIds.has(node.id)) {
      toggleExpandedNode(node.id);
      return;
    }

    const direction = event.key.replace('Arrow', '').toLowerCase() as 'left' | 'right' | 'up' | 'down';
    const target = getDirectionalNode(graph.nodes, node.id, direction);

    if (target) {
      focusNode(target.id);
    }
  };

  return (
  <div
    ref={canvasRef}
    className={cn(
      'absolute inset-0 select-none overflow-hidden bg-[radial-gradient(circle_at_1px_1px,rgba(113,113,122,0.24)_1px,transparent_0)] [background-size:24px_24px]',
      isPanning ? 'cursor-grabbing' : 'cursor-grab',
    )}
    style={{ overscrollBehavior: 'none', touchAction: 'none' }}
    onPointerCancel={handleCanvasPointerEnd}
    onPointerDown={handleCanvasPointerDown}
    onPointerMove={handleCanvasPointerMove}
    onPointerUp={handleCanvasPointerEnd}
  >
    <div
      className='absolute left-0 top-0 origin-top-left will-change-transform'
      style={{
        height: graph.height,
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
        width: graph.width,
      }}
    >
      <svg
        className='absolute inset-0'
        height={graph.height}
        viewBox={`0 0 ${graph.width} ${graph.height}`}
        width={graph.width}
      >
        {renderedEdges.map(edge => {
          const from = graph.positioned.get(edge.from);
          const to = graph.positioned.get(edge.to);
          const fromFocusLevel = getNodeFocusLevel(edge.from, nodeFocusLevels);
          const toFocusLevel = getNodeFocusLevel(edge.to, nodeFocusLevels);
          const edgeFocusLevel =
            nodeFocusLevels === null
              ? 'normal'
              : fromFocusLevel === 'distant' || toFocusLevel === 'distant'
                ? 'distant'
                : fromFocusLevel === 'context' || toFocusLevel === 'context'
                  ? 'context'
                  : 'primary';
          const hovered = edgeHover?.id === edge.id;
          const hoverable = hasEdgeNavigationHint(edge.kind);

          if (!from || !to) {
            return null;
          }

          return (
            <Fragment key={edge.id}>
              <path
                className={cn(
                  'pointer-events-none fill-none transition-[opacity,stroke-width]',
                  hovered ? 'stroke-[2.5] opacity-100' : 'stroke-[1.5]',
                  !hovered &&
                    (edgeFocusLevel === 'distant'
                      ? 'opacity-[0.08]'
                      : edgeFocusLevel === 'context'
                        ? 'opacity-[0.35]'
                        : 'opacity-75'),
                  relationStyle[edge.kind],
                )}
                d={edgePath(from, to)}
              />
              {hoverable ? (
                <path
                  className='fill-none stroke-transparent stroke-[14]'
                  d={edgePath(from, to)}
                  style={{ pointerEvents: 'stroke' }}
                  onPointerEnter={event => showEdgeHint(edge.id, event)}
                  onPointerLeave={scheduleEdgeHintHide}
                />
              ) : null}
            </Fragment>
          );
        })}
      </svg>

      {graph.nodes.map(node => {
        const focusLevel = getNodeFocusLevel(node.id, nodeFocusLevels);
        const selected = node.id === selectedNode?.id;
        const sproutIndex = sproutingNodeDelays.get(node.id);
        const branchStats = expandableBranchStatsByParent.get(node.id);

        return (
          <div
            key={node.id}
            className={cn(
              'absolute transition-[left,top] duration-300 ease-out motion-reduce:transition-none',
              typeof sproutIndex === 'number' && 'atlas-sprout-node',
            )}
            style={{
              ...(typeof sproutIndex === 'number'
                ? {
                    animation: 'atlas-node-sprout 420ms cubic-bezier(0.16, 1, 0.3, 1) both',
                    animationDelay: `${Math.min(sproutIndex, 8) * 55}ms`,
                  }
                : {}),
              height: node.height,
              left: node.x,
              top: node.y,
              width: node.width,
              zIndex:
                focusLevel === 'distant'
                  ? 0
                  : selected
                    ? 30
                    : focusLevel === 'primary'
                      ? 20
                      : 10,
            }}
            onMouseEnter={() => setHoveredNodeId(node.id)}
            onMouseLeave={() => setHoveredNodeId(null)}
          >
            <div aria-hidden='true' className={nodeShieldClassName(node)} />
            <NodeCard
              focusLevel={focusLevel}
              node={node}
              onDoubleClick={() => openFullNode(node.id)}
              onKeyDown={event => handleNodeKeyDown(node, event)}
              onSelect={() => selectNode(node.id, { focus: autoFocusEnabled })}
              selected={selected}
              setElement={element => {
                if (element) {
                  nodeElementsRef.current.set(node.id, element);
                } else {
                  nodeElementsRef.current.delete(node.id);
                }
              }}
              tabbable={node.id === tabbableNodeId}
            />
            <BranchSproutToggle
              directChildCount={branchStats?.directChildCount ?? 0}
              expanded={expandedNodeIds.has(node.id)}
              focusLevel={focusLevel}
              nodeId={node.id}
              onToggle={() => toggleExpandedNode(node.id)}
              totalDescendantCount={branchStats?.totalDescendantCount ?? 0}
            />
          </div>
        );
      })}
    </div>
  </div>
  );
};
