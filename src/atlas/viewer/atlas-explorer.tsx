'use client';

import { Columns3, GitBranch, Network } from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { AtlasExecutionStreamProjection } from '@/atlas/model/execution-stream';
import { getOperationItemModel } from '@/atlas/model/item-kind';
import { parseEntityModel } from '@/atlas/markdown/entity-model';
import { parseOperationModel } from '@/atlas/markdown/operation-model';
import type {
  PlanWorkstreamNode,
  PlanWorkstreamSnapshot,
} from '@/atlas/model/snapshot';
import { ExecutionStreamView } from '@/atlas/viewer/execution-stream-view';
import { atlasDetailSurfaceChangedEvent } from '@/atlas/viewer/detail-surface-events';
import { recordRecentAtlasNode } from '@/atlas/viewer/recent-nodes';
import { cn } from '@/lib/classes';
import {
  extractSemanticSignals,
  type SemanticSignal,
} from './markdown/semantic-signals';
import { type NodeContentState } from './detail/detail-content-state';
import { allStatuses } from './detail/detail-evolution';
import type { RelationDirection } from './detail/detail-relations';
import {
  fullMarkdownModalTabs,
  type FullMarkdownModalTab,
} from './detail/detail-tabs';
import { FullDetailSurface } from './detail/full-detail-surface';
import { type MarkdownRenderContext } from './markdown/markdown-references';
import { GlobalAtlasBoard } from './board/atlas-board';
import {
  buildBoardColumns,
  getProjectMembershipsByNodeId,
} from './board/board-model';
import { AtlasMapCanvas } from './map/atlas-map-canvas';
import { AtlasMapControls } from './map/atlas-map-controls';
import { MapEdgeHint } from './map/map-edge-hint';
import {
  getGraphLayout,
  getNodeFocusLevels,
  getRenderedEdges,
} from './map/map-graph';
import {
  getAncestorIds,
  getDescendantIds,
  getExpandedVisibleNodeIds,
  getHierarchyIndex,
  getInitialExpandedNodeIds,
  getStatusVisibleNodeIds,
  rootNodeId,
  type HierarchyIndex,
} from './map/map-hierarchy';
import { SelectionPanel } from './map/selection-panel';
import { useMapPointerGestures } from './map/use-map-pointer-gestures';
import { useMapViewport } from './map/use-map-viewport';
import { AtlasSearch } from './search/atlas-search';

type PlanWorkstreamExplorerProps = {
  executionStreams?: AtlasExecutionStreamProjection[];
  isAuthenticated?: boolean;
  snapshot: PlanWorkstreamSnapshot;
  workspaceSlug?: string;
};

const defaultFullMarkdownModalTab: FullMarkdownModalTab = 'overview';

const isFullMarkdownModalTab = (value: string | null): value is FullMarkdownModalTab =>
  fullMarkdownModalTabs.some(tab => tab === value);

type EdgeHoverHint = {
  clientX: number;
  clientY: number;
  edgeId: string;
};

type AtlasView = 'board' | 'map' | 'sessions';

type AtlasRouteState = {
  fullNodeId: string | null;
  fullNodeTab: FullMarkdownModalTab;
  selectedNodeId: string | null;
};

const emptyRouteState: AtlasRouteState = {
  fullNodeId: null,
  fullNodeTab: defaultFullMarkdownModalTab,
  selectedNodeId: null,
};

const readAtlasRouteState = (): AtlasRouteState => {
  if (typeof globalThis.window === 'undefined') {
    return emptyRouteState;
  }

  const searchParams = new URL(globalThis.location.href).searchParams;
  const fullNodeId = searchParams.get('full');
  const requestedFullNodeTab = searchParams.get('section');

  return {
    fullNodeId,
    fullNodeTab:
      fullNodeId && isFullMarkdownModalTab(requestedFullNodeTab)
        ? requestedFullNodeTab
        : defaultFullMarkdownModalTab,
    selectedNodeId: searchParams.get('node'),
  };
};

const readAtlasView = (): AtlasView => {
  if (typeof globalThis.window === 'undefined') return 'map';

  const requestedView = new URL(globalThis.location.href).searchParams.get('view');
  return requestedView === 'board' || requestedView === 'sessions' ? requestedView : 'map';
};

const getAtlasRouteUrl = (state: AtlasRouteState) => {
  const nextUrl = new URL(
    typeof globalThis.window === 'undefined' ? 'http://atlas.local/' : globalThis.location.href,
  );

  if (state.selectedNodeId) {
    nextUrl.searchParams.set('node', state.selectedNodeId);
  } else {
    nextUrl.searchParams.delete('node');
  }

  if (state.fullNodeId) {
    nextUrl.searchParams.set('full', state.fullNodeId);
  } else {
    nextUrl.searchParams.delete('full');
  }

  if (state.fullNodeId && state.fullNodeTab !== defaultFullMarkdownModalTab) {
    nextUrl.searchParams.set('section', state.fullNodeTab);
  } else {
    nextUrl.searchParams.delete('section');
  }

  return nextUrl;
};

const getAtlasRouteHref = (state: AtlasRouteState) => {
  const nextUrl = getAtlasRouteUrl(state);

  return `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
};

const writeAtlasRouteState = (state: AtlasRouteState, mode: 'push' | 'replace' = 'push') => {
  if (typeof globalThis.window === 'undefined') {
    return;
  }

  const nextUrl = getAtlasRouteUrl(state);

  const currentPath = `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`;
  const nextPath = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;

  if (currentPath === nextPath) {
    return;
  }

  const historyMethod = mode === 'replace' ? 'replaceState' : 'pushState';
  globalThis.history[historyMethod]({ atlas: true }, '', nextUrl);
};

const getEdgeHintPosition = (hint: EdgeHoverHint) => {
  if (typeof globalThis.window === 'undefined') {
    return { left: hint.clientX + 14, top: hint.clientY + 14 };
  }

  return {
    left: Math.min(hint.clientX + 14, globalThis.window.innerWidth - 280),
    top: Math.min(hint.clientY + 14, globalThis.window.innerHeight - 96),
  };
};

export const PlanWorkstreamExplorer = ({
  executionStreams = [],
  isAuthenticated = false,
  snapshot,
  workspaceSlug,
}: PlanWorkstreamExplorerProps) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [atlasView, setAtlasView] = useState<AtlasView>('map');
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(() =>
    getInitialExpandedNodeIds(snapshot.nodes, snapshot.edges),
  );
  const [sproutingNodeDelays, setSproutingNodeDelays] = useState<Map<string, number>>(
    () => new Map(),
  );
  const [detailOpen, setDetailOpen] = useState(false);
  const [fullNodeId, setFullNodeId] = useState<string | null>(null);
  const [fullNodeHistoryIds, setFullNodeHistoryIds] = useState<string[]>([]);
  const [fullNodeTabsById, setFullNodeTabsById] = useState<Map<string, FullMarkdownModalTab>>(
    () => new Map(),
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [edgeFocusBackNodeId, setEdgeFocusBackNodeId] = useState<string | null>(null);
  const [edgeHoverHint, setEdgeHoverHint] = useState<EdgeHoverHint | null>(null);
  const [autoFocusEnabled, setAutoFocusEnabled] = useState(true);
  const [selectedBoardProjectId, setSelectedBoardProjectId] = useState('');
  const [showBoardHistory, setShowBoardHistory] = useState(false);
  const [nodeContentByKey, setNodeContentByKey] = useState<Map<string, NodeContentState>>(
    () => new Map(),
  );
  const boardNodeRefs = useRef(new Map<string, HTMLElement>());
  const requestedNodeContentKeysRef = useRef(new Set<string>());
  const hasAppliedInitialRouteRef = useRef(false);
  const edgeHoverHideTimeoutRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const sproutAnimationTimeoutRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const referenceNodes = useMemo(() => {
    const nodesByReferenceId = new Map<string, PlanWorkstreamNode>();

    for (const node of [...(snapshot.documents ?? []), ...snapshot.nodes]) {
      nodesByReferenceId.set(node.id, node);
    }

    return [...nodesByReferenceId.values()];
  }, [snapshot.documents, snapshot.nodes]);
  const nodesById = useMemo(
    () => new Map(referenceNodes.map(node => [node.id, node])),
    [referenceNodes],
  );
  const mapNodes = useMemo(
    () => snapshot.nodes.filter(node => node.kind !== 'plan'),
    [snapshot.nodes],
  );
  const canvasNodeIds = useMemo(() => new Set(mapNodes.map(node => node.id)), [mapNodes]);
  const mapEdges = useMemo(
    () =>
      snapshot.edges.filter(edge => canvasNodeIds.has(edge.from) && canvasNodeIds.has(edge.to)),
    [canvasNodeIds, snapshot.edges],
  );
  const nodesByPath = useMemo(() => {
    const nodes = new Map<string, PlanWorkstreamNode>();

    for (const node of referenceNodes) {
      if (node.path) {
        nodes.set(node.path, node);
      }

      if (node.sourceFilePath) {
        nodes.set(node.sourceFilePath, node);
      }

    }

    return nodes;
  }, [referenceNodes]);
  const nodesBySemanticId = useMemo(
    () =>
      new Map(
        referenceNodes
          .filter(node => node.semanticId)
          .map(node => [node.semanticId as string, node] as const),
      ),
    [referenceNodes],
  );
  const semanticSignalsByTargetId = useMemo(() => {
    const signalsByTargetId = new Map<string, SemanticSignal[]>();

    for (const sourceNode of referenceNodes) {
      for (const signal of extractSemanticSignals(sourceNode)) {
        const existingSignals = signalsByTargetId.get(signal.targetSemanticId) ?? [];
        signalsByTargetId.set(signal.targetSemanticId, [...existingSignals, signal]);
      }
    }

    return signalsByTargetId;
  }, [referenceNodes]);
  const hierarchyIndex = useMemo(
    () => getHierarchyIndex(mapNodes, mapEdges),
    [mapEdges, mapNodes],
  );
  const statusVisibleNodeIds = useMemo(
    () => getStatusVisibleNodeIds(mapNodes, mapEdges, allStatuses),
    [mapEdges, mapNodes],
  );
  const visibleNodeIds = useMemo(
    () =>
      getExpandedVisibleNodeIds(
        mapNodes,
        statusVisibleNodeIds,
        hierarchyIndex.parentByChild,
        expandedNodeIds,
      ),
    [expandedNodeIds, hierarchyIndex.parentByChild, mapNodes, statusVisibleNodeIds],
  );
  const expandableBranchStatsByParent = useMemo(() => {
    const branchStatsByParent = new Map<
      string,
      { directChildCount: number; totalDescendantCount: number }
    >();

    for (const [parentId, childIds] of hierarchyIndex.primaryChildrenByParent) {
      const directChildCount = childIds.filter(childId => statusVisibleNodeIds.has(childId)).length;

      if (directChildCount > 0) {
        const totalDescendantCount = getDescendantIds(
          parentId,
          hierarchyIndex.primaryChildrenByParent,
        ).filter(descendantId => statusVisibleNodeIds.has(descendantId)).length;

        branchStatsByParent.set(parentId, { directChildCount, totalDescendantCount });
      }
    }

    return branchStatsByParent;
  }, [hierarchyIndex.primaryChildrenByParent, statusVisibleNodeIds]);
  const initialExpandedNodeIds = useMemo(
    () => getInitialExpandedNodeIds(mapNodes, mapEdges),
    [mapEdges, mapNodes],
  );
  const visibleNodes = useMemo(
    () => mapNodes.filter(node => visibleNodeIds.has(node.id)),
    [mapNodes, visibleNodeIds],
  );
  const boardProjects = useMemo(
    () =>
      [...snapshot.nodes]
        .filter(node => node.kind === 'project')
        .sort((left, right) => left.shortTitle.localeCompare(right.shortTitle)),
    [snapshot.nodes],
  );
  const projectMembershipsByNodeId = useMemo(
    () => getProjectMembershipsByNodeId(boardProjects, snapshot.nodes, snapshot.edges),
    [boardProjects, snapshot.edges, snapshot.nodes],
  );
  const globalBoardColumns = useMemo(
    () => buildBoardColumns(referenceNodes, snapshot.edges, selectedBoardProjectId),
    [referenceNodes, selectedBoardProjectId, snapshot.edges],
  );
  const visibleEdges = useMemo(
    () =>
      mapEdges.filter(edge => visibleNodeIds.has(edge.from) && visibleNodeIds.has(edge.to)),
    [mapEdges, visibleNodeIds],
  );
  const renderedEdges = useMemo(() => getRenderedEdges(visibleEdges), [visibleEdges]);
  const selectedNode = selectedNodeId ? (nodesById.get(selectedNodeId) ?? null) : null;
  const fullNode = fullNodeId ? nodesById.get(fullNodeId) : null;
  const fullNodeContentKey = JSON.stringify([workspaceSlug, snapshot.generatedAt, fullNodeId]);
  const fullNodeHasInlineMarkdown = fullNode?.markdown !== undefined;
  const fullNodeContent = fullNode
    ? fullNode.markdown !== undefined
      ? ({ status: 'loaded', markdown: fullNode.markdown } as const)
      : (nodeContentByKey.get(fullNodeContentKey) ?? { status: 'loading' as const })
    : null;
  const fullNodeWithContent =
    fullNode && fullNodeContent?.status === 'loaded'
      ? {
          ...fullNode,
          markdown: fullNodeContent.markdown,
          itemModel:
            fullNode.kind === 'entity'
              ? { kind: 'entity' as const, entity: parseEntityModel(fullNodeContent.markdown) }
              : fullNode.kind === 'operation'
                ? parseOperationModel(
                    fullNodeContent.markdown,
                    getOperationItemModel(fullNode)?.realizationRefs,
                    getOperationItemModel(fullNode)?.invariantsPreserved?.[0]?.ownerReference,
                  )
              : fullNode.itemModel,
        }
      : fullNode;
  const fullNodeNavigationBackNode =
    fullNodeHistoryIds.length > 0
      ? (nodesById.get(fullNodeHistoryIds[fullNodeHistoryIds.length - 1] ?? '') ?? null)
      : null;
  const fullNodeActiveTab = fullNode
    ? (fullNodeTabsById.get(fullNode.id) ?? defaultFullMarkdownModalTab)
    : defaultFullMarkdownModalTab;

  useEffect(() => {
    globalThis.dispatchEvent(
      new CustomEvent(atlasDetailSurfaceChangedEvent, { detail: Boolean(fullNode) }),
    );
  }, [fullNode]);

  useEffect(() => {
    if (!fullNode || !workspaceSlug) return;

    recordRecentAtlasNode({
      href: getAtlasRouteHref({
        fullNodeId: fullNode.id,
        fullNodeTab: fullNodeActiveTab,
        selectedNodeId,
      }),
      id: fullNode.id,
      kind: fullNode.kind,
      title: fullNode.shortTitle,
      workspaceSlug,
    });
  }, [fullNode, fullNodeActiveTab, selectedNodeId, workspaceSlug]);
  const edgeHover = edgeHoverHint
    ? (renderedEdges.find(edge => edge.id === edgeHoverHint.edgeId) ?? null)
    : null;
  const edgeHoverTargetNodeId = edgeHover
    ? selectedNodeId === edgeHover.to
      ? edgeHover.from
      : edgeHover.to
    : null;
  const edgeHoverSourceNodeId = edgeHover
    ? selectedNodeId === edgeHover.to
      ? edgeHover.to
      : edgeHover.from
    : null;
  const edgeHoverDirection: RelationDirection | null = edgeHover
    ? edgeHover.reciprocal
      ? 'both'
      : selectedNodeId === edgeHover.to
        ? 'in'
        : 'out'
    : null;
  const edgeHoverTargetNode = edgeHoverTargetNodeId
    ? (nodesById.get(edgeHoverTargetNodeId) ?? null)
    : null;
  const edgeHoverSourceNode = edgeHoverSourceNodeId
    ? (nodesById.get(edgeHoverSourceNodeId) ?? null)
    : null;
  const edgeHoverPosition = edgeHoverHint ? getEdgeHintPosition(edgeHoverHint) : null;
  const edgeFocusBackNode = edgeFocusBackNodeId
    ? (nodesById.get(edgeFocusBackNodeId) ?? null)
    : null;
  const graph = useMemo(
    () => getGraphLayout(visibleNodes, visibleEdges),
    [visibleEdges, visibleNodes],
  );
  const nodeFocusLevels = useMemo(() => {
    const activeNodeIds = new Set<string>();

    if (selectedNodeId && visibleNodeIds.has(selectedNodeId)) {
      activeNodeIds.add(selectedNodeId);
    }

    if (hoveredNodeId && visibleNodeIds.has(hoveredNodeId)) {
      activeNodeIds.add(hoveredNodeId);
    }

    if (edgeHover) {
      activeNodeIds.add(edgeHover.from);
      activeNodeIds.add(edgeHover.to);
    }

    return getNodeFocusLevels({
      activeNodeIds,
      hierarchyIndex,
      visibleEdges,
      visibleNodeIds,
    });
  }, [edgeHover, hierarchyIndex, hoveredNodeId, selectedNodeId, visibleEdges, visibleNodeIds]);
  const outgoing = selectedNode
    ? snapshot.edges.filter(edge => edge.from === selectedNode.id)
    : [];
  const incoming = selectedNode ? snapshot.edges.filter(edge => edge.to === selectedNode.id) : [];
  const fullNodeEdges = snapshot.edges;

  useEffect(() => {
    if (
      !fullNodeId ||
      fullNodeHasInlineMarkdown ||
      requestedNodeContentKeysRef.current.has(fullNodeContentKey)
    ) {
      return;
    }

    const requestedKeys = requestedNodeContentKeysRef.current;
    requestedKeys.add(fullNodeContentKey);
    const controller = new AbortController();
    let completed = false;
    const setContent = (content: NodeContentState) => {
      setNodeContentByKey(current => new Map(current).set(fullNodeContentKey, content));
    };
    setContent({ status: 'loading' });

    const contentSearchParams = new URLSearchParams({ nodeId: fullNodeId });
    if (workspaceSlug) contentSearchParams.set('workspace', workspaceSlug);

    void fetch(`/api/node-content?${contentSearchParams.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response): Promise<NodeContentState> => {
        if (response.status === 401) return { status: 'session-expired' };
        if (!response.ok) {
          throw new Error(`Atlas node content request failed with ${response.status}.`);
        }

        const { markdown } = (await response.json()) as { markdown: string };
        return { status: 'loaded', markdown };
      })
      .then(
        content => {
          if (controller.signal.aborted) return;
          completed = true;
          setContent(content);
        },
        () => {
          if (controller.signal.aborted) return;
          completed = true;
          setContent({ status: 'error' });
        },
      );

    return () => {
      controller.abort();
      if (!completed) requestedKeys.delete(fullNodeContentKey);
    };
  }, [fullNodeId, fullNodeHasInlineMarkdown, fullNodeContentKey, workspaceSlug]);

  const mapViewport = useMapViewport(graph, atlasView === 'map');
  const { canvasRef, deferFocusNode, focusNode, resetViewport, viewport, zoomBy } = mapViewport;

  useEffect(() => {
    if (
      selectedBoardProjectId &&
      !boardProjects.some(project => project.id === selectedBoardProjectId)
    ) {
      setSelectedBoardProjectId('');
    }
  }, [boardProjects, selectedBoardProjectId]);

  useEffect(
    () => () => {
      if (edgeHoverHideTimeoutRef.current !== null) {
        globalThis.clearTimeout(edgeHoverHideTimeoutRef.current);
      }

      if (sproutAnimationTimeoutRef.current !== null) {
        globalThis.clearTimeout(sproutAnimationTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedNodeId || visibleNodeIds.has(selectedNodeId)) {
      return;
    }

    setSelectedNodeId(null);
    setDetailOpen(false);
    writeAtlasRouteState(
      { fullNodeId, fullNodeTab: fullNodeActiveTab, selectedNodeId: null },
      'replace',
    );
  }, [fullNodeActiveTab, fullNodeId, selectedNodeId, visibleNodeIds]);

  const resetBranches = () => {
    setExpandedNodeIds(new Set(initialExpandedNodeIds));
  };

  const revealNodePath = useCallback(
    (nodeId: string) => {
      const ancestorIds = getAncestorIds(nodeId, hierarchyIndex.parentByChild);

      if (ancestorIds.length === 0) {
        return;
      }

      setExpandedNodeIds(current => {
        const next = new Set(current);
        let changed = false;

        for (const ancestorId of ancestorIds) {
          if (next.has(ancestorId)) {
            continue;
          }

          next.add(ancestorId);
          changed = true;
        }

        return changed ? next : current;
      });
    },
    [hierarchyIndex.parentByChild],
  );

  const selectNode = (nodeId: string, input: { focus?: boolean; route?: boolean } = {}) => {
    revealNodePath(nodeId);
    setSelectedNodeId(nodeId);
    setDetailOpen(true);
    setFullNodeId(null);
    setFullNodeHistoryIds([]);
    setHoveredNodeId(null);

    if (input.route ?? true) {
      writeAtlasRouteState({
        fullNodeId: null,
        fullNodeTab: defaultFullMarkdownModalTab,
        selectedNodeId: nodeId,
      });
    }

    if (input.focus ?? autoFocusEnabled) {
      focusNode(nodeId);
    }
  };

  const clearSelection = (input: { route?: boolean } = {}) => {
    setSelectedNodeId(null);
    setDetailOpen(false);
    setFullNodeHistoryIds([]);
    setHoveredNodeId(null);

    if (input.route ?? true) {
      writeAtlasRouteState({
        fullNodeId,
        fullNodeTab: fullNodeActiveTab,
        selectedNodeId: null,
      });
    }
  };

  const openFullNode = useCallback(
    (nodeId: string) => {
      const isCanvasNode = canvasNodeIds.has(nodeId);

      if (isCanvasNode) {
        revealNodePath(nodeId);
        setSelectedNodeId(nodeId);
        setHoveredNodeId(null);
      }

      if (fullNodeId && fullNodeId !== nodeId) {
        setFullNodeHistoryIds(current => {
          const next =
            current[current.length - 1] === fullNodeId ? current : [...current, fullNodeId];

          return next.slice(-24);
        });
      }

      const nextFullNodeTab =
        fullNodeTabsById.get(nodeId) ?? defaultFullMarkdownModalTab;

      setFullNodeId(nodeId);
      writeAtlasRouteState({
        fullNodeId: nodeId,
        fullNodeTab: nextFullNodeTab,
        selectedNodeId: isCanvasNode ? nodeId : selectedNodeId,
      });
    },
    [canvasNodeIds, fullNodeId, fullNodeTabsById, revealNodePath, selectedNodeId],
  );

  const closeFullNode = () => {
    setFullNodeId(null);
    setFullNodeHistoryIds([]);
    writeAtlasRouteState({
      fullNodeId: null,
      fullNodeTab: defaultFullMarkdownModalTab,
      selectedNodeId,
    });
  };

  const returnToOntologyMap = useCallback(() => {
    const targetNodeId =
      fullNodeId && canvasNodeIds.has(fullNodeId)
        ? fullNodeId
        : selectedNodeId && canvasNodeIds.has(selectedNodeId)
          ? selectedNodeId
          : null;

    setAtlasView('map');
    setFullNodeId(null);
    setFullNodeHistoryIds([]);
    setHoveredNodeId(null);
    setSelectedNodeId(targetNodeId);
    setDetailOpen(Boolean(targetNodeId));

    if (targetNodeId) {
      revealNodePath(targetNodeId);
      focusNode(targetNodeId);
    }

    if (typeof globalThis.window !== 'undefined') {
      const nextUrl = getAtlasRouteUrl({
        fullNodeId: null,
        fullNodeTab: defaultFullMarkdownModalTab,
        selectedNodeId: targetNodeId,
      });
      nextUrl.searchParams.delete('view');
      nextUrl.searchParams.delete('session');
      globalThis.history.pushState({ atlas: true }, '', nextUrl);
    }
  }, [canvasNodeIds, focusNode, fullNodeId, revealNodePath, selectedNodeId]);

  const navigateFullNodeBack = useCallback(() => {
    const previousNodeId = fullNodeHistoryIds[fullNodeHistoryIds.length - 1];

    if (!previousNodeId) {
      return;
    }

    const previousNode = nodesById.get(previousNodeId);
    const isCanvasNode = canvasNodeIds.has(previousNodeId);

    setFullNodeHistoryIds(current => current.slice(0, -1));

    if (isCanvasNode) {
      revealNodePath(previousNodeId);
      setSelectedNodeId(previousNodeId);
      setHoveredNodeId(null);
    }

    const previousNodeTab =
      fullNodeTabsById.get(previousNodeId) ?? defaultFullMarkdownModalTab;

    setFullNodeId(previousNodeId);
    writeAtlasRouteState(
      {
        fullNodeId: previousNodeId,
        fullNodeTab: previousNodeTab,
        selectedNodeId: isCanvasNode ? previousNodeId : selectedNodeId,
      },
      'replace',
    );

    if (isCanvasNode && previousNode && atlasView === 'map') {
      focusNode(previousNode.id);
    }
  }, [
    atlasView,
    canvasNodeIds,
    focusNode,
    fullNodeHistoryIds,
    fullNodeTabsById,
    nodesById,
    revealNodePath,
    selectedNodeId,
  ]);

  const setFullNodeActiveTab = useCallback(
    (nodeId: string, tab: FullMarkdownModalTab) => {
      setFullNodeTabsById(current => {
        if (current.get(nodeId) === tab) {
          return current;
        }

        const next = new Map(current);
        next.set(nodeId, tab);
        return next;
      });

      if (fullNodeId === nodeId) {
        writeAtlasRouteState({ fullNodeId: nodeId, fullNodeTab: tab, selectedNodeId });
      }
    },
    [fullNodeId, selectedNodeId],
  );

  const boardSourceNode = nodesById.get(rootNodeId) ?? snapshot.nodes[0];
  const boardMarkdownContext = useMemo<MarkdownRenderContext | null>(
    () =>
      boardSourceNode
        ? {
            nodesById,
            nodesByPath,
            nodesBySemanticId,
            onOpenFull: openFullNode,
            sourceNode: boardSourceNode,
          }
        : null,
    [boardSourceNode, nodesById, nodesByPath, nodesBySemanticId, openFullNode],
  );
  const registerBoardNode = useCallback((nodeId: string, element: HTMLElement | null) => {
    if (element) {
      boardNodeRefs.current.set(nodeId, element);
      return;
    }

    boardNodeRefs.current.delete(nodeId);
  }, []);
  const clearEdgeHoverHideTimeout = () => {
    if (edgeHoverHideTimeoutRef.current === null) {
      return;
    }

    globalThis.clearTimeout(edgeHoverHideTimeoutRef.current);
    edgeHoverHideTimeoutRef.current = null;
  };

  const showEdgeHint = (edgeId: string, event: ReactPointerEvent<SVGPathElement>) => {
    clearEdgeHoverHideTimeout();
    setEdgeHoverHint({
      clientX: event.clientX,
      clientY: event.clientY,
      edgeId,
    });
  };

  const scheduleEdgeHintHide = () => {
    clearEdgeHoverHideTimeout();
    edgeHoverHideTimeoutRef.current = globalThis.setTimeout(() => {
      setEdgeHoverHint(null);
      edgeHoverHideTimeoutRef.current = null;
    }, 240);
  };

  const focusEdgeTarget = () => {
    if (!edgeHover || !edgeHoverTargetNodeId) {
      return;
    }

    setEdgeFocusBackNodeId(selectedNodeId ?? edgeHoverSourceNodeId ?? edgeHover.from);
    setEdgeHoverHint(null);
    selectNode(edgeHoverTargetNodeId, { focus: true });
  };

  const focusEdgeBackNode = () => {
    if (!edgeFocusBackNodeId) {
      return;
    }

    const nextBackNodeId = selectedNodeId;
    selectNode(edgeFocusBackNodeId, { focus: true });
    setEdgeFocusBackNodeId(nextBackNodeId);
  };

  const toggleExpandedNode = (nodeId: string) => {
    const isExpanding = !expandedNodeIds.has(nodeId);

    if (autoFocusEnabled) {
      deferFocusNode(nodeId);
    }

    if (sproutAnimationTimeoutRef.current !== null) {
      globalThis.clearTimeout(sproutAnimationTimeoutRef.current);
      sproutAnimationTimeoutRef.current = null;
    }

    if (isExpanding) {
      const directChildIds = (hierarchyIndex.primaryChildrenByParent.get(nodeId) ?? []).filter(
        childId => statusVisibleNodeIds.has(childId),
      );

      setSproutingNodeDelays(
        new Map(directChildIds.map((childId, childIndex) => [childId, childIndex])),
      );
      sproutAnimationTimeoutRef.current = globalThis.setTimeout(() => {
        setSproutingNodeDelays(new Map());
        sproutAnimationTimeoutRef.current = null;
      }, 700);
    } else {
      setSproutingNodeDelays(new Map());
    }

    setExpandedNodeIds(current => {
      const next = new Set(current);
      const descendantIds = getDescendantIds(nodeId, hierarchyIndex.primaryChildrenByParent);

      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }

      for (const descendantId of descendantIds) {
        next.delete(descendantId);
      }

      return next;
    });
  };

  useEffect(() => {
    if (hasAppliedInitialRouteRef.current) {
      return;
    }

    hasAppliedInitialRouteRef.current = true;
    const routeState = readAtlasRouteState();
    const requestedView = readAtlasView();
    setAtlasView(requestedView === 'sessions' && !isAuthenticated ? 'map' : requestedView);
    const routeSelectedNodeId =
      routeState.selectedNodeId && canvasNodeIds.has(routeState.selectedNodeId)
        ? routeState.selectedNodeId
        : null;
    const routeFullNodeId =
      routeState.fullNodeId && nodesById.has(routeState.fullNodeId) ? routeState.fullNodeId : null;

    if (routeSelectedNodeId) {
      revealNodePath(routeSelectedNodeId);
      setSelectedNodeId(routeSelectedNodeId);
      setDetailOpen(true);
      focusNode(routeSelectedNodeId);
    }

    if (routeFullNodeId) {
      setFullNodeId(routeFullNodeId);
      setFullNodeTabsById(current => {
        const next = new Map(current);
        next.set(routeFullNodeId, routeState.fullNodeTab);
        return next;
      });
    }
  }, [canvasNodeIds, focusNode, isAuthenticated, nodesById, revealNodePath]);

  useEffect(() => {
    const handlePopState = () => {
      const routeState = readAtlasRouteState();
      const requestedView = readAtlasView();
      setAtlasView(requestedView === 'sessions' && !isAuthenticated ? 'map' : requestedView);
      const nextSelectedNodeId =
        routeState.selectedNodeId && canvasNodeIds.has(routeState.selectedNodeId)
          ? routeState.selectedNodeId
          : null;
      const nextFullNodeId =
        routeState.fullNodeId && nodesById.has(routeState.fullNodeId)
          ? routeState.fullNodeId
          : null;

      if (nextSelectedNodeId) {
        revealNodePath(nextSelectedNodeId);
        focusNode(nextSelectedNodeId);
      }

      setSelectedNodeId(nextSelectedNodeId);
      setDetailOpen(Boolean(nextSelectedNodeId));
      setFullNodeId(nextFullNodeId);
      if (nextFullNodeId) {
        setFullNodeTabsById(current => {
          const next = new Map(current);
          next.set(nextFullNodeId, routeState.fullNodeTab);
          return next;
        });
      }
      setFullNodeHistoryIds(current => {
        if (!nextFullNodeId) {
          return [];
        }

        return current[current.length - 1] === nextFullNodeId ? current.slice(0, -1) : current;
      });
      setHoveredNodeId(null);
    };

    globalThis.addEventListener('popstate', handlePopState);

    return () => globalThis.removeEventListener('popstate', handlePopState);
  }, [canvasNodeIds, focusNode, isAuthenticated, nodesById, revealNodePath]);

  const { isPanning, handleCanvasPointerDown, handleCanvasPointerMove, handleCanvasPointerEnd } =
    useMapPointerGestures(mapViewport, {
      onToggleBranch: toggleExpandedNode,
      onSelectNode: nodeId => selectNode(nodeId, { focus: autoFocusEnabled }),
      onClearSelection: clearSelection,
    });

  return (
    <main className='fixed inset-0 overflow-hidden bg-background text-foreground'>
      {atlasView === 'map' ? (
        <AtlasMapCanvas
          canvasRef={canvasRef}
          isPanning={isPanning}
          handleCanvasPointerEnd={handleCanvasPointerEnd}
          handleCanvasPointerDown={handleCanvasPointerDown}
          handleCanvasPointerMove={handleCanvasPointerMove}
          graph={graph}
          viewport={viewport}
          renderedEdges={renderedEdges}
          nodeFocusLevels={nodeFocusLevels}
          edgeHover={edgeHover}
          showEdgeHint={showEdgeHint}
          scheduleEdgeHintHide={scheduleEdgeHintHide}
          selectedNode={selectedNode}
          sproutingNodeDelays={sproutingNodeDelays}
          expandableBranchStatsByParent={expandableBranchStatsByParent}
          setHoveredNodeId={setHoveredNodeId}
          openFullNode={openFullNode}
          selectNode={selectNode}
          autoFocusEnabled={autoFocusEnabled}
          expandedNodeIds={expandedNodeIds}
          toggleExpandedNode={toggleExpandedNode}
        />
      ) : atlasView === 'board' && boardMarkdownContext ? (
        <GlobalAtlasBoard
          columns={globalBoardColumns}
          markdownContext={boardMarkdownContext}
          nodesById={nodesById}
          onOpenFull={openFullNode}
          onProjectChange={setSelectedBoardProjectId}
          onShowHistoryChange={setShowBoardHistory}
          projects={boardProjects}
          registerNode={registerBoardNode}
          selectedProjectId={selectedBoardProjectId}
          selectedNodeId={selectedNodeId}
          showHistory={showBoardHistory}
          snapshotEdges={snapshot.edges}
        />
      ) : atlasView === 'sessions' ? (
        <ExecutionStreamView
          executionStreams={executionStreams}
          onOpenPlan={openFullNode}
          snapshot={snapshot}
        />
      ) : null}

      {atlasView === 'map' &&
      edgeHover &&
      edgeHoverPosition &&
      edgeHoverSourceNode &&
      edgeHoverDirection &&
      edgeHoverTargetNode ? (
        <MapEdgeHint
          direction={edgeHoverDirection}
          kind={edgeHover.kind}
          position={edgeHoverPosition}
          target={edgeHoverTargetNode}
          onKeepOpen={clearEdgeHoverHideTimeout}
          onDismiss={scheduleEdgeHintHide}
          onSelect={focusEdgeTarget}
        />
      ) : null}

      <div className='pointer-events-none absolute inset-x-0 top-0 z-20 h-36 bg-gradient-to-b from-background/95 via-background/55 to-transparent' />

      <div className='pointer-events-auto absolute left-1/2 top-4 z-40 grid -translate-x-1/2 grid-cols-3 gap-1 rounded-lg border border-border/70 bg-background/78 p-1.5 shadow-lg backdrop-blur-xl'>
        {(
          [
            { icon: Network, label: 'Map', value: 'map' },
            { icon: Columns3, label: 'Board', value: 'board' },
            { icon: GitBranch, label: 'Sessions', value: 'sessions' },
          ] satisfies Array<{
            icon: typeof Network;
            label: string;
            value: AtlasView;
          }>
        ).map(item => {
          const Icon = item.icon;
          const active = atlasView === item.value;
          const unavailable = item.value === 'sessions' && !isAuthenticated;

          return (
            <span key={item.value} className='group/nav relative'>
              <button
                type='button'
                aria-disabled={unavailable || undefined}
                aria-describedby={unavailable ? 'sessions-auth-hint' : undefined}
                className={cn(
                  'inline-flex h-9 min-w-24 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors max-sm:min-w-10 max-sm:px-2',
                  active
                    ? 'bg-primary/12 text-foreground shadow-sm ring-1 ring-primary/45'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  unavailable &&
                    'cursor-not-allowed opacity-45 hover:bg-transparent hover:text-muted-foreground',
                )}
                title={unavailable ? undefined : item.label}
                onClick={() => {
                  if (unavailable) return;

                  setAtlasView(item.value);
                  if (typeof globalThis.window !== 'undefined') {
                    const nextUrl = new URL(globalThis.location.href);
                    if (item.value === 'map') nextUrl.searchParams.delete('view');
                    else nextUrl.searchParams.set('view', item.value);
                    if (item.value !== 'sessions') nextUrl.searchParams.delete('session');
                    globalThis.history.replaceState({}, '', nextUrl);
                  }
                }}
              >
                <Icon className='size-4' />
                <span className='max-sm:sr-only'>{item.label}</span>
              </button>
              {unavailable ? (
                <span
                  id='sessions-auth-hint'
                  role='tooltip'
                  className='pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-56 -translate-x-1/2 translate-y-1 rounded-md border border-border/70 bg-popover/95 px-2.5 py-1.5 text-center text-[11px] font-normal leading-4 text-muted-foreground opacity-0 shadow-lg backdrop-blur-md transition-[opacity,transform] group-hover/nav:translate-y-0 group-hover/nav:opacity-100 group-focus-within/nav:translate-y-0 group-focus-within/nav:opacity-100'
                >
                  Sign in with GitHub to view your Sessions
                </span>
              ) : null}
            </span>
          );
        })}
      </div>

      <AtlasSearch nodes={referenceNodes} onOpenNode={openFullNode} />

      {atlasView === 'map' ? (
        <AtlasMapControls
          edgeFocusBackNode={edgeFocusBackNode}
          focusEdgeBackNode={focusEdgeBackNode}
          autoFocusEnabled={autoFocusEnabled}
          setAutoFocusEnabled={setAutoFocusEnabled}
          resetBranches={resetBranches}
          zoomBy={zoomBy}
          resetViewport={resetViewport}
          selectedNode={selectedNode}
          detailOpen={detailOpen}
          setDetailOpen={setDetailOpen}
        />
      ) : null}

      {atlasView === 'map' && selectedNode && detailOpen ? (
        <SelectionPanel
          incoming={incoming}
          node={selectedNode}
          nodesById={nodesById}
          nodesByPath={nodesByPath}
          nodesBySemanticId={nodesBySemanticId}
          onClose={clearSelection}
          onOpenFull={openFullNode}
          onSelect={selectNode}
          outgoing={outgoing}
          semanticSignals={
            selectedNode.semanticId
              ? (semanticSignalsByTargetId.get(selectedNode.semanticId) ?? [])
              : []
          }
        />
      ) : null}

      {fullNodeWithContent && fullNodeContent ? (
        <FullDetailSurface
          projectionRevision={snapshot.generatedAt}
          workspaceSlug={workspaceSlug}
          activeTab={fullNodeActiveTab}
          edges={fullNodeEdges}
          evidence={snapshot.evidence ?? []}
          releases={snapshot.releases ?? []}
          getNodeHref={nodeId =>
            getAtlasRouteHref({
              fullNodeId: nodeId,
              fullNodeTab:
                fullNodeTabsById.get(nodeId) ?? defaultFullMarkdownModalTab,
              selectedNodeId: canvasNodeIds.has(nodeId) ? nodeId : selectedNodeId,
            })
          }
          getTabHref={tab =>
            getAtlasRouteHref({
              fullNodeId: fullNodeWithContent.id,
              fullNodeTab: tab,
              selectedNodeId,
            })
          }
          navigationBackNode={fullNodeNavigationBackNode}
          nodesById={nodesById}
          nodesByPath={nodesByPath}
          nodesBySemanticId={nodesBySemanticId}
          node={fullNodeWithContent}
          projectMemberships={
            boardProjects.length > 1 && fullNodeWithContent.kind !== 'project'
              ? (projectMembershipsByNodeId.get(fullNodeWithContent.id) ?? [])
              : []
          }
          onActiveTabChange={tab => setFullNodeActiveTab(fullNodeWithContent.id, tab)}
          onClose={closeFullNode}
          onNavigateBack={navigateFullNodeBack}
          onReturnToMap={returnToOntologyMap}
          onOpenFull={openFullNode}
          semanticSignals={
            fullNodeWithContent.semanticId
              ? (semanticSignalsByTargetId.get(fullNodeWithContent.semanticId) ?? [])
              : []
          }
          contentStatus={fullNodeContent.status}
        />
      ) : null}
    </main>
  );
};
