import {
  ArrowDown,
  ArrowRight,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AtlasLoadingMark } from '@/components/atlas-loading-mark';
import { type ActivityGraphLensProjection } from '@/atlas/viewer/activity-graph-lens';
import {
  activityGraphEdgeLabel,
  activityGraphRevealDelta,
  buildActivityGraphEdgePath,
  buildActivityGraphLayout,
} from '@/atlas/viewer/activity-graph-layout';
import {
  buildActivityGraphElkLayout,
  type ActivityGraphElkLayout,
  type ActivityGraphLayoutDirection,
} from '@/atlas/viewer/activity-graph-elk-layout';
import {
  getDirectionalNavigationTarget,
  type SpatialNavigationDirection,
} from '@/atlas/viewer/spatial-keyboard-navigation';
import { cn } from '@/lib/classes';
import {
  IconButton,
  type Viewport,
} from '../explorer-presentation';

const emptyActivityGraphLayout: ActivityGraphElkLayout = {
  edges: [],
  height: 0,
  nodes: [],
  width: 0,
};

export const InteractionActivityGraphLens = ({
  onSelect,
  projection,
  rightOcclusion = 0,
  selectedNodeId,
}: {
  onSelect: (nodeId: string) => void;
  projection: ActivityGraphLensProjection;
  rightOcclusion?: number;
  selectedNodeId: string;
}) => {
  const backTransitions = new Set(projection.backTransitions);
  const fallbackLayout = useMemo(() => buildActivityGraphLayout(projection), [projection]);
  const [layoutDirection, setLayoutDirection] = useState<ActivityGraphLayoutDirection>('vertical');
  const [layoutState, setLayoutState] = useState<{
    direction: ActivityGraphLayoutDirection;
    layout: ActivityGraphElkLayout;
    projection: ActivityGraphLensProjection;
  } | null>(null);
  const matchingLayout = layoutState?.direction === layoutDirection &&
    layoutState.projection === projection
    ? layoutState.layout
    : null;
  const layoutReady = matchingLayout !== null;
  const layout = matchingLayout
    ? matchingLayout
    : emptyActivityGraphLayout;
  useEffect(() => {
    let active = true;
    void buildActivityGraphElkLayout(projection, layoutDirection)
      .then(nextLayout => {
        if (active) setLayoutState({ direction: layoutDirection, layout: nextLayout, projection });
      })
      .catch(() => {
        if (active) {
          setLayoutState({
            direction: layoutDirection,
            layout: { ...fallbackLayout, edges: [] },
            projection,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [fallbackLayout, layoutDirection, projection]);
  const layoutNodesById = useMemo(
    () => new Map(layout.nodes.map(node => [node.id, node])),
    [layout.nodes],
  );
  const canvasRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<Viewport>({ x: 32, y: 32, scale: 1 });
  const rightOcclusionRef = useRef(rightOcclusion);
  rightOcclusionRef.current = rightOcclusion;
  const dragRef = useRef<{
    moved: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const [viewport, setViewport] = useState(viewportRef.current);
  const [isPanning, setIsPanning] = useState(false);
  const keyboardNodes = useMemo(
    () => layout.nodes.map(node => ({
      id: node.id,
      x: node.x + node.width / 2,
      y: node.y + node.height / 2,
    })),
    [layout.nodes],
  );

  const applyActivityViewport = useCallback((next: Viewport) => {
    viewportRef.current = next;
    setViewport(next);
  }, []);

  const fitActivityGraph = useCallback(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    if (!canvas || !content) return;

    const canvasRect = canvas.getBoundingClientRect();
    const availableWidth = Math.max(0, canvasRect.width - rightOcclusionRef.current);
    const padding = 40;
    const scale = Math.min(
      1,
      Math.max(
        0.42,
        Math.min(
          (availableWidth - padding * 2) / content.offsetWidth,
          (canvasRect.height - padding * 2) / content.offsetHeight,
        ),
      ),
    );
    const entryNode = projection.entry
      ? layoutNodesById.get(projection.entry.id)
      : undefined;
    const centeredX = (availableWidth - content.offsetWidth * scale) / 2;
    const entryAnchoredX = entryNode
      ? availableWidth / 2 - (entryNode.x + entryNode.width / 2) * scale
      : centeredX;

    applyActivityViewport({
      scale,
      x: layoutDirection === 'vertical' ? entryAnchoredX : centeredX,
      y: (canvasRect.height - content.offsetHeight * scale) / 2,
    });
  }, [applyActivityViewport, layoutDirection, layoutNodesById, projection.entry]);

  const zoomActivityGraph = useCallback(
    (delta: number, anchor?: { x: number; y: number }) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const current = viewportRef.current;
      const nextScale = Math.min(1.6, Math.max(0.42, current.scale + delta));
      const point = anchor ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
      const ratio = nextScale / current.scale;
      applyActivityViewport({
        scale: nextScale,
        x: point.x - (point.x - current.x) * ratio,
        y: point.y - (point.y - current.y) * ratio,
      });
    },
    [applyActivityViewport],
  );

  useLayoutEffect(() => {
    fitActivityGraph();
  }, [fitActivityGraph, layout, projection, rightOcclusion]);

  const handleActivityWheel = useCallback(
    (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();

      if (event.ctrlKey || event.metaKey) {
        zoomActivityGraph(-event.deltaY * 0.003, {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
        return;
      }

      const current = viewportRef.current;
      applyActivityViewport({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      });
    },
    [applyActivityViewport, zoomActivityGraph],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.addEventListener('wheel', handleActivityWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleActivityWheel);
  }, [handleActivityWheel]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if ((event.target as HTMLElement).closest('[data-activity-node-id], [data-activity-controls]')) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const current = viewportRef.current;
    dragRef.current = {
      moved: false,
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
    const deltaX = event.clientX - drag.startClientX;
    const deltaY = event.clientY - drag.startClientY;
    if (Math.hypot(deltaX, deltaY) > 4) drag.moved = true;
    applyActivityViewport({
      ...viewportRef.current,
      x: drag.startX + deltaX,
      y: drag.startY + deltaY,
    });
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    suppressClickRef.current = Boolean(drag?.moved);
    dragRef.current = null;
    setIsPanning(false);
  };

  const revealActivityNode = useCallback(
    (nodeId: string) => {
      const canvas = canvasRef.current;
      const node = Array.from(
        canvas?.querySelectorAll<HTMLElement>('[data-activity-node-id]') ?? [],
      ).find(candidate => candidate.dataset.activityNodeId === nodeId);
      if (!canvas || !node) return;

      const canvasRect = canvas.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      const { x: deltaX, y: deltaY } = activityGraphRevealDelta(canvasRect, nodeRect, {
        rightOcclusion: rightOcclusionRef.current,
      });

      if (deltaX !== 0 || deltaY !== 0) {
        const current = viewportRef.current;
        applyActivityViewport({
          ...current,
          x: current.x + deltaX,
          y: current.y + deltaY,
        });
      }
    },
    [applyActivityViewport],
  );

  const handleActivityKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const directionByKey: Partial<Record<string, SpatialNavigationDirection>> = {
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
    };
    const direction = directionByKey[event.key];
    if (!direction) return;

    const target = getDirectionalNavigationTarget(selectedNodeId, direction, keyboardNodes);
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();
    onSelect(target.id);
    globalThis.requestAnimationFrame(() => revealActivityNode(target.id));
  };

  const layoutTransitions = projection.transitions.flatMap(transition => {
    const source = layoutNodesById.get(transition.from);
    const target = layoutNodesById.get(transition.to);
    if (!source || !target) return [];
    const isReturning = backTransitions.has(transition) || (
      layoutDirection === 'horizontal'
        ? target.x <= source.x
        : target.y <= source.y
    );
    const elkEdge = layout.edges.find(edge => edge.id === transition.id);
    return [{
      isBack: isReturning,
      label: activityGraphEdgeLabel(transition),
      labelX: elkEdge?.labelX ?? (source.x + source.width + target.x) / 2,
      labelY: elkEdge?.labelY ?? (
        source.y + source.height / 2 + target.y + target.height / 2
      ) / 2,
      path: elkEdge?.path || buildActivityGraphEdgePath(
        source,
        target,
        isReturning,
        layout.height,
      ),
      transition,
    }];
  });

  return (
    <div
      ref={canvasRef}
      aria-activedescendant={
        selectedNodeId ? `activity-node-${selectedNodeId}` : undefined
      }
      aria-label='Activity graph'
      aria-busy={!layoutReady}
      aria-keyshortcuts='ArrowUp ArrowDown ArrowLeft ArrowRight'
      className={cn(
        'relative h-full min-h-[30rem] select-none overflow-hidden bg-[radial-gradient(circle_at_1px_1px,rgba(113,113,122,0.18)_1px,transparent_0)] [background-size:22px_22px] focus:outline-none',
        isPanning ? 'cursor-grabbing' : 'cursor-grab',
      )}
      role='region'
      tabIndex={0}
      style={{ overscrollBehavior: 'none', touchAction: 'none' }}
      onClickCapture={event => {
        if (!suppressClickRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClickRef.current = false;
      }}
      onPointerCancel={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onKeyDown={handleActivityKeyDown}
    >
      {!layoutReady ? (
        <div
          aria-label='Laying out activity graph'
          className='absolute inset-0 grid place-items-center'
          role='status'
        >
          <AtlasLoadingMark className='size-12 opacity-55' />
        </div>
      ) : null}
      <div
        ref={contentRef}
        className='absolute left-0 top-0 origin-top-left will-change-transform'
        style={{
          height: layout.height,
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
          width: layout.width,
        }}
      >
        <svg
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 overflow-visible'
          height={layout.height}
          width={layout.width}
        >
          <defs>
            <marker id='activity-arrowhead' markerHeight='8' markerWidth='8' orient='auto' refX='7' refY='4'>
              <path className='fill-primary/60' d='M 0 0 L 8 4 L 0 8 z' />
            </marker>
          </defs>
          {layoutTransitions.map(({ isBack, path, transition }) => (
            <path
              className={cn(
                'fill-none stroke-primary/45 [stroke-width:1.5]',
                isBack && '[stroke-dasharray:5_5] stroke-primary/30',
              )}
              d={path}
              key={transition.id}
              markerEnd='url(#activity-arrowhead)'
            />
          ))}
        </svg>

        {layoutTransitions.map(({ label, labelX, labelY, transition }) => label ? (
          <span
            className='pointer-events-none absolute max-w-36 -translate-x-1/2 -translate-y-1/2 rounded bg-background/90 px-1.5 py-0.5 text-center font-mono text-[8px] leading-tight text-muted-foreground'
            key={`${transition.id}-label`}
            style={{ left: labelX, top: labelY }}
          >
            {label}
          </span>
        ) : null)}

        {layout.nodes.map(node => {
          const selected = selectedNodeId === node.id;
          const selectNode = () => {
            onSelect(node.id);
            canvasRef.current?.focus({ preventScroll: true });
            globalThis.requestAnimationFrame(() => revealActivityNode(node.id));
          };

          if (node.kind === 'merge') {
            return (
              <button
                id={`activity-node-${node.id}`}
                aria-label={`merge: ${node.label}`}
                data-activity-node-id={node.id}
                className={cn(
                  'absolute flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed px-3 text-left transition-colors',
                  selected
                    ? 'border-primary/70 bg-primary/[0.1] text-primary ring-2 ring-primary/20'
                    : 'border-border/60 bg-background/90 text-foreground hover:border-primary/45',
                )}
                key={node.id}
                onClick={selectNode}
                style={{ height: node.height, left: node.x, top: node.y, width: node.width }}
                tabIndex={-1}
                type='button'
              >
                <span className='size-2.5 rotate-45 border border-current bg-background' />
                <span className='truncate text-xs font-medium'>{node.label}</span>
              </button>
            );
          }

          return (
            <button
              id={`activity-node-${node.id}`}
              aria-label={`${node.kind}: ${node.label}`}
              data-activity-node-id={node.id}
              className={cn(
                'absolute cursor-pointer rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                node.kind === 'outcome'
                  ? 'rounded-xl border-emerald-400/40 bg-emerald-400/[0.09] shadow-[inset_3px_0_0_rgb(52_211_153_/_0.7)] hover:border-emerald-300/60'
                  : selected
                    ? 'border-primary/65 bg-primary/[0.09] shadow-[inset_3px_0_0_hsl(var(--primary))]'
                    : 'border-border/55 bg-background/90 hover:border-primary/35',
                selected && 'ring-2 ring-primary/20',
              )}
              key={node.id}
              onClick={selectNode}
              style={{ height: node.height, left: node.x, top: node.y, width: node.width }}
              tabIndex={-1}
              type='button'
            >
              <span className={cn(
                'flex items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.12em]',
                node.kind === 'outcome' ? 'text-emerald-300' : 'text-primary',
              )}>
                {node.kind}
                {node.responsibility ? <span className='text-muted-foreground'>{node.responsibility}</span> : null}
              </span>
              <span className='mt-1.5 block line-clamp-2 text-sm font-medium leading-snug text-foreground'>{node.label}</span>
            </button>
          );
        })}
      </div>
      <div
        data-activity-controls
        className='absolute right-3 top-3 flex items-center gap-0.5'
      >
        <IconButton
          bare
          label={`Activity graph layout: ${layoutDirection}. Switch to ${
            layoutDirection === 'vertical' ? 'horizontal' : 'vertical'
          }`}
          onClick={() => setLayoutDirection(current => (
            current === 'vertical' ? 'horizontal' : 'vertical'
          ))}
        >
          {layoutDirection === 'vertical'
            ? <ArrowDown className='size-4' />
            : <ArrowRight className='size-4' />}
        </IconButton>
        <IconButton bare label='Zoom out activity graph' onClick={() => zoomActivityGraph(-0.2)}>
          <Minus className='size-4' />
        </IconButton>
        <IconButton bare label='Fit activity graph' onClick={fitActivityGraph}>
          <RotateCcw className='size-4' />
        </IconButton>
        <IconButton bare label='Zoom in activity graph' onClick={() => zoomActivityGraph(0.2)}>
          <Plus className='size-4' />
        </IconButton>
      </div>
    </div>
  );
};
