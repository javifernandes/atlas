import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Viewport } from '../explorer-presentation';
import { amplifyZoomRatio, clampScale } from './map-zoom';
import type { useMapViewport } from './use-map-viewport';

type PointerPoint = {
  clientX: number;
  clientY: number;
};

type GestureState =
  | {
      mode: 'pan';
      hasMoved: boolean;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startCollapseToggle: boolean;
      startCollapseToggleNodeId: string | null;
      startNodeId: string | null;
      startX: number;
      startY: number;
    }
  | {
      mode: 'pinch';
      startCenterX: number;
      startCenterY: number;
      startDistance: number;
      startScale: number;
      startX: number;
      startY: number;
    };

const getPointerDistance = (left: PointerPoint, right: PointerPoint) =>
  Math.hypot(left.clientX - right.clientX, left.clientY - right.clientY);

const getPointerCenter = (left: PointerPoint, right: PointerPoint, rect: DOMRect) => ({
  x: (left.clientX + right.clientX) / 2 - rect.left,
  y: (left.clientY + right.clientY) / 2 - rect.top,
});

export const useMapPointerGestures = (
  { applyViewport, cancelViewportAnimation, canvasRef, viewportRef }: Pick<
    ReturnType<typeof useMapViewport>,
    'applyViewport' | 'cancelViewportAnimation' | 'canvasRef' | 'viewportRef'
  >,
  { onToggleBranch, onSelectNode, onClearSelection }: {
    onToggleBranch: (nodeId: string) => void;
    onSelectNode: (nodeId: string) => void;
    onClearSelection: () => void;
  },
) => {
  const [isPanning, setIsPanning] = useState(false);
  const pointersRef = useRef(new Map<number, PointerPoint>());
  const gestureRef = useRef<GestureState | null>(null);

  const setPinchGesture = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const points = [...pointersRef.current.values()];

    if (!rect || points.length < 2) {
      return;
    }

    const [left, right] = points;
    const center = getPointerCenter(left, right, rect);
    gestureRef.current = {
      mode: 'pinch',
      startCenterX: center.x,
      startCenterY: center.y,
      startDistance: getPointerDistance(left, right),
      startScale: viewportRef.current.scale,
      startX: viewportRef.current.x,
      startY: viewportRef.current.y,
    };
  };

  const setPanGesture = (
    pointerId: number,
    point: PointerPoint,
    startNodeId: string | null,
    startCollapseToggleNodeId: string | null = null,
  ) => {
    gestureRef.current = {
      mode: 'pan',
      hasMoved: false,
      pointerId,
      startClientX: point.clientX,
      startClientY: point.clientY,
      startCollapseToggle: Boolean(startCollapseToggleNodeId),
      startCollapseToggleNodeId,
      startNodeId,
      startX: viewportRef.current.x,
      startY: viewportRef.current.y,
    };
  };

  const handleCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    cancelViewportAnimation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { clientX: event.clientX, clientY: event.clientY };
    const targetCollapseToggle = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-collapse-toggle]',
    );
    const targetNodeId = targetCollapseToggle
      ? null
      : ((event.target as HTMLElement).closest<HTMLElement>('[data-node-id]')?.dataset.nodeId ??
        null);
    const targetCollapseToggleNodeId = targetCollapseToggle?.dataset.collapseNodeId ?? null;
    pointersRef.current.set(event.pointerId, point);
    setIsPanning(true);

    if (pointersRef.current.size >= 2) {
      setPinchGesture();
      return;
    }

    setPanGesture(event.pointerId, point, targetNodeId, targetCollapseToggleNodeId);
  };

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = { clientX: event.clientX, clientY: event.clientY };

    if (!pointersRef.current.has(event.pointerId)) {
      return;
    }

    pointersRef.current.set(event.pointerId, point);
    const gesture = gestureRef.current;

    if (!gesture) {
      return;
    }

    if (gesture.mode === 'pinch') {
      const rect = canvasRef.current?.getBoundingClientRect();
      const points = [...pointersRef.current.values()];

      if (!rect || points.length < 2 || gesture.startDistance === 0) {
        return;
      }

      const [left, right] = points;
      const center = getPointerCenter(left, right, rect);
      const nextScale = clampScale(
        gesture.startScale *
          amplifyZoomRatio(
            getPointerDistance(left, right) / gesture.startDistance,
            gesture.startScale,
          ),
      );
      const worldX = (gesture.startCenterX - gesture.startX) / gesture.startScale;
      const worldY = (gesture.startCenterY - gesture.startY) / gesture.startScale;

      applyViewport(() => ({
        scale: nextScale,
        x: center.x - worldX * nextScale,
        y: center.y - worldY * nextScale,
      }));
      return;
    }

    if (gesture.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - gesture.startClientX;
    const deltaY = event.clientY - gesture.startClientY;

    if (Math.hypot(deltaX, deltaY) > 4) {
      gestureRef.current = { ...gesture, hasMoved: true };
    }

    applyViewport(current => ({
      ...current,
      x: gesture.startX + deltaX,
      y: gesture.startY + deltaY,
    }));
  };

  const handleCanvasPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size === 0) {
      if (gesture?.mode === 'pan' && gesture.pointerId === event.pointerId && !gesture.hasMoved) {
        if (gesture.startCollapseToggleNodeId) {
          onToggleBranch(gesture.startCollapseToggleNodeId);
        } else if (gesture.startNodeId) {
          onSelectNode(gesture.startNodeId);
        } else if (!gesture.startCollapseToggle) {
          onClearSelection();
        }
      }

      gestureRef.current = null;
      setIsPanning(false);
      return;
    }

    const [remainingPointerId, remainingPoint] = [...pointersRef.current.entries()][0];
    setPanGesture(remainingPointerId, remainingPoint, null);
  };

  return { isPanning, handleCanvasPointerDown, handleCanvasPointerMove, handleCanvasPointerEnd };
};
