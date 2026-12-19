import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Viewport } from '../explorer-presentation';
import type { getGraphLayout, PositionedNode } from './map-graph';
import { amplifyZoomRatio, clampScale, getZoomSensitivityMultiplier } from './map-zoom';

type NativeGestureEvent = Event & {
  clientX?: number;
  clientY?: number;
  scale?: number;
};

type NativeWheelEvent = WheelEvent & {
  wheelDelta?: number;
};

type NativeGestureState = {
  anchorX: number;
  anchorY: number;
  startScale: number;
  startX: number;
  startY: number;
};

const fallbackViewport: Viewport = { x: 36, y: 96, scale: 0.06 };
const wheelZoomSpeed = 0.0042;
const focusScale = 0.86;

export const useMapViewport = (graph: ReturnType<typeof getGraphLayout>, enabled: boolean) => {
  const [viewport, setViewport] = useState<Viewport>(fallbackViewport);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<Viewport>(fallbackViewport);
  const hasInitializedViewportRef = useRef(false);
  const viewportAnimationRef = useRef<number | null>(null);
  const pendingFocusNodeIdRef = useRef<string | null>(null);
  const nativeGestureRef = useRef<NativeGestureState | null>(null);

  const getFitViewport = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();

    if (!rect || graph.width === 0 || graph.height === 0) {
      return fallbackViewport;
    }

    const padding = 48;
    const availableWidth = Math.max(120, rect.width - padding * 2);
    const availableHeight = Math.max(120, rect.height - padding * 2);
    const scale = clampScale(
      Math.min(availableWidth / graph.width, availableHeight / graph.height),
    );

    return {
      scale,
      x: (rect.width - graph.width * scale) / 2,
      y: (rect.height - graph.height * scale) / 2,
    };
  }, [graph.height, graph.width]);

  const cancelViewportAnimation = useCallback(() => {
    if (viewportAnimationRef.current === null) {
      return;
    }

    globalThis.cancelAnimationFrame(viewportAnimationRef.current);
    viewportAnimationRef.current = null;
  }, []);

  const animateViewportTo = useCallback(
    (target: Viewport) => {
      cancelViewportAnimation();
      const start = viewportRef.current;

      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        viewportRef.current = target;
        setViewport(target);
        return;
      }

      const startedAt = performance.now();
      const travelDistance = Math.hypot(target.x - start.x, target.y - start.y);
      const durationMs = Math.min(720, Math.max(480, 420 + travelDistance * 0.18));

      const step = (time: number) => {
        const progress = Math.min(1, (time - startedAt) / durationMs);
        const eased = progress ** 3 * (progress * (progress * 6 - 15) + 10);
        const next = {
          scale: start.scale + (target.scale - start.scale) * eased,
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
        };

        viewportRef.current = next;
        setViewport(next);

        if (progress < 1) {
          viewportAnimationRef.current = globalThis.requestAnimationFrame(step);
          return;
        }

        viewportAnimationRef.current = null;
      };

      viewportAnimationRef.current = globalThis.requestAnimationFrame(step);
    },
    [cancelViewportAnimation],
  );

  const getFocusedViewport = useCallback((node: PositionedNode) => {
    const rect = canvasRef.current?.getBoundingClientRect();

    if (!rect) {
      return null;
    }

    const scale = clampScale(Math.max(viewportRef.current.scale, focusScale));
    const nodeCenterX = node.x + node.width / 2;
    const nodeCenterY = node.y + node.height / 2;

    const focusXRatio = rect.width >= 1024 ? 0.34 : 0.44;

    return {
      scale,
      x: rect.width * focusXRatio - nodeCenterX * scale,
      y: rect.height * 0.48 - nodeCenterY * scale,
    };
  }, []);

  const focusNode = useCallback(
    (nodeId: string) => {
      const node = graph.positioned.get(nodeId);

      if (!node) {
        pendingFocusNodeIdRef.current = nodeId;
        return;
      }

      const next = getFocusedViewport(node);

      if (!next) {
        pendingFocusNodeIdRef.current = nodeId;
        return;
      }

      pendingFocusNodeIdRef.current = null;
      animateViewportTo(next);
    },
    [animateViewportTo, getFocusedViewport, graph.positioned],
  );

  const applyViewport = (updater: (current: Viewport) => Viewport) => {
    cancelViewportAnimation();
    setViewport(current => {
      const next = updater(current);
      viewportRef.current = next;
      return next;
    });
  };

  useLayoutEffect(() => {
    if (hasInitializedViewportRef.current) {
      return;
    }

    if (!canvasRef.current || graph.width === 0 || graph.height === 0) {
      return;
    }

    const next = getFitViewport();
    hasInitializedViewportRef.current = true;
    viewportRef.current = next;
    setViewport(next);
  }, [getFitViewport, graph.height, graph.width]);

  useEffect(() => {
    const pendingNodeId = pendingFocusNodeIdRef.current;

    if (!pendingNodeId) {
      return;
    }

    focusNode(pendingNodeId);
  });

  useEffect(() => cancelViewportAnimation, [cancelViewportAnimation]);

  useEffect(() => {
    if (!enabled) {
      nativeGestureRef.current = null;
      return;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const shouldHandleMapGesture = (event: NativeGestureEvent | NativeWheelEvent) => {
      const target = event.target instanceof Element ? event.target : null;

      if (target && !canvas.contains(target)) {
        return false;
      }

      if (!target) {
        const rect = canvas.getBoundingClientRect();
        const clientX = event.clientX;
        const clientY = event.clientY;

        return (
          typeof clientX === 'number' &&
          typeof clientY === 'number' &&
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        );
      }

      const isNodeTarget = Boolean(target.closest('[data-node-id]'));
      const isMapControlTarget = Boolean(target.closest('[data-collapse-toggle]'));
      const isInteractiveTarget = Boolean(target.closest('input, textarea, select, button, a'));

      return !isInteractiveTarget || isNodeTarget || isMapControlTarget;
    };

    const handleNativeWheel = (event: NativeWheelEvent) => {
      if (!shouldHandleMapGesture(event)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      cancelViewportAnimation();

      if (nativeGestureRef.current) {
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const deltaX = event.deltaX * unit;
      const deltaY = event.deltaY * unit;
      const isZoomGesture = event.ctrlKey || event.metaKey || Math.abs(event.deltaZ) > 0;

      if (!isZoomGesture) {
        setViewport(current => {
          const next = {
            ...current,
            x: current.x - deltaX,
            y: current.y - deltaY,
          };

          viewportRef.current = next;
          return next;
        });
        return;
      }

      const pointerX = event.clientX - rect.left;
      const pointerY = event.clientY - rect.top;
      const wheelDelta =
        Math.abs(deltaY) > 0
          ? deltaY
          : typeof event.wheelDelta === 'number'
            ? -event.wheelDelta
            : 0;

      setViewport(current => {
        const nextScale = clampScale(
          current.scale *
            Math.exp(-wheelDelta * wheelZoomSpeed * getZoomSensitivityMultiplier(current.scale)),
        );
        const ratio = nextScale / current.scale;
        const next = {
          scale: nextScale,
          x: pointerX - (pointerX - current.x) * ratio,
          y: pointerY - (pointerY - current.y) * ratio,
        };

        viewportRef.current = next;
        return next;
      });
    };

    const getGesturePoint = (event: NativeGestureEvent) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = event.clientX;
      const clientY = event.clientY;
      const hasClientPoint =
        typeof clientX === 'number' &&
        Number.isFinite(clientX) &&
        typeof clientY === 'number' &&
        Number.isFinite(clientY);

      return {
        x: hasClientPoint ? clientX - rect.left : rect.width / 2,
        y: hasClientPoint ? clientY - rect.top : rect.height / 2,
      };
    };

    const handleGestureStart = (event: NativeGestureEvent) => {
      if (!shouldHandleMapGesture(event)) {
        return;
      }

      event.preventDefault();
      cancelViewportAnimation();
      const point = getGesturePoint(event);
      nativeGestureRef.current = {
        anchorX: point.x,
        anchorY: point.y,
        startScale: viewportRef.current.scale,
        startX: viewportRef.current.x,
        startY: viewportRef.current.y,
      };
    };

    const handleGestureChange = (event: NativeGestureEvent) => {
      if (!shouldHandleMapGesture(event)) {
        return;
      }

      event.preventDefault();
      const gesture = nativeGestureRef.current;
      const eventScale = typeof event.scale === 'number' ? event.scale : Number.NaN;

      if (!gesture || !Number.isFinite(eventScale) || eventScale <= 0) {
        return;
      }

      setViewport(() => {
        const nextScale = clampScale(
          gesture.startScale * amplifyZoomRatio(eventScale, gesture.startScale),
        );
        const worldX = (gesture.anchorX - gesture.startX) / gesture.startScale;
        const worldY = (gesture.anchorY - gesture.startY) / gesture.startScale;
        const next = {
          scale: nextScale,
          x: gesture.anchorX - worldX * nextScale,
          y: gesture.anchorY - worldY * nextScale,
        };

        viewportRef.current = next;
        return next;
      });
    };

    const handleGestureEnd = (event: NativeGestureEvent) => {
      if (!shouldHandleMapGesture(event)) {
        return;
      }

      event.preventDefault();
      nativeGestureRef.current = null;
    };

    globalThis.addEventListener('wheel', handleNativeWheel, {
      capture: true,
      passive: false,
    });
    globalThis.addEventListener('gesturestart', handleGestureStart as EventListener, {
      capture: true,
      passive: false,
    });
    globalThis.addEventListener('gesturechange', handleGestureChange as EventListener, {
      capture: true,
      passive: false,
    });
    globalThis.addEventListener('gestureend', handleGestureEnd as EventListener, {
      capture: true,
      passive: false,
    });

    return () => {
      globalThis.removeEventListener('wheel', handleNativeWheel, { capture: true });
      globalThis.removeEventListener('gesturestart', handleGestureStart as EventListener, {
        capture: true,
      });
      globalThis.removeEventListener('gesturechange', handleGestureChange as EventListener, {
        capture: true,
      });
      globalThis.removeEventListener('gestureend', handleGestureEnd as EventListener, {
        capture: true,
      });
    };
  }, [enabled, cancelViewportAnimation]);

  const resetViewport = () => {
    applyViewport(() => getFitViewport());
  };

  const zoomBy = (delta: number) => {
    applyViewport(current => ({ ...current, scale: clampScale(current.scale + delta) }));
  };

  const deferFocusNode = (nodeId: string) => {
    pendingFocusNodeIdRef.current = nodeId;
  };

  return {
    applyViewport,
    cancelViewportAnimation,
    canvasRef,
    deferFocusNode,
    focusNode,
    resetViewport,
    viewport,
    viewportRef,
    zoomBy,
  };
};
