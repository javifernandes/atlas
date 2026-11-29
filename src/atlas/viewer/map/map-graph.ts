import type {
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import {
  getAncestorIds,
  getDescendantIds,
  getHierarchyEdges,
  rootNodeId,
  type HierarchyIndex,
} from './map-hierarchy';

export type PositionedNode = PlanWorkstreamNode & {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RenderedPlanWorkstreamEdge = PlanWorkstreamEdge & {
  reciprocal?: boolean;
};

export type NodeFocusLevel = 'context' | 'distant' | 'normal' | 'primary';

const getReciprocalEdgeKey = (edge: PlanWorkstreamEdge) => [edge.from, edge.to].sort().join('<->');

export const getRenderedEdges = (edges: PlanWorkstreamEdge[]): RenderedPlanWorkstreamEdge[] => {
  const supportEdgesByDirection = new Map<string, PlanWorkstreamEdge>();

  for (const edge of edges) {
    if (edge.kind !== 'supports') {
      continue;
    }

    supportEdgesByDirection.set(`${edge.from}->${edge.to}`, edge);
  }

  const renderedEdges: RenderedPlanWorkstreamEdge[] = [];
  const renderedReciprocalKeys = new Set<string>();

  for (const edge of edges) {
    if (edge.kind !== 'supports') {
      renderedEdges.push(edge);
      continue;
    }

    const reciprocalEdge = supportEdgesByDirection.get(`${edge.to}->${edge.from}`);

    if (!reciprocalEdge) {
      renderedEdges.push(edge);
      continue;
    }

    const reciprocalKey = getReciprocalEdgeKey(edge);

    if (renderedReciprocalKeys.has(reciprocalKey)) {
      continue;
    }

    const [canonicalEdge] = [edge, reciprocalEdge].sort((left, right) =>
      left.id.localeCompare(right.id),
    );

    renderedReciprocalKeys.add(reciprocalKey);
    renderedEdges.push({
      ...canonicalEdge,
      id: `${reciprocalKey}:supports:reciprocal`,
      reciprocal: true,
    });
  }

  return renderedEdges;
};

const nodeFocusLevelRank: Record<NodeFocusLevel, number> = {
  context: 2,
  distant: 0,
  normal: 1,
  primary: 3,
};

const markNodeFocusLevel = (
  levels: Map<string, NodeFocusLevel>,
  visibleNodeIds: Set<string>,
  nodeId: string,
  focusLevel: Exclude<NodeFocusLevel, 'distant' | 'normal'>,
) => {
  if (!visibleNodeIds.has(nodeId)) {
    return;
  }

  const currentFocusLevel = levels.get(nodeId);

  if (
    !currentFocusLevel ||
    nodeFocusLevelRank[focusLevel] > nodeFocusLevelRank[currentFocusLevel]
  ) {
    levels.set(nodeId, focusLevel);
  }
};

export const getNodeFocusLevel = (
  nodeId: string,
  focusLevels: Map<string, NodeFocusLevel> | null,
): NodeFocusLevel => {
  if (!focusLevels) {
    return 'normal';
  }

  return focusLevels.get(nodeId) ?? 'distant';
};

export const getNodeFocusLevels = ({
  activeNodeIds,
  hierarchyIndex,
  visibleEdges,
  visibleNodeIds,
}: {
  activeNodeIds: Set<string>;
  hierarchyIndex: HierarchyIndex;
  visibleEdges: PlanWorkstreamEdge[];
  visibleNodeIds: Set<string>;
}) => {
  const visibleActiveNodeIds = [...activeNodeIds].filter(nodeId => visibleNodeIds.has(nodeId));

  if (visibleActiveNodeIds.length === 0) {
    return null;
  }

  const levels = new Map<string, NodeFocusLevel>();

  for (const nodeId of visibleActiveNodeIds) {
    markNodeFocusLevel(levels, visibleNodeIds, nodeId, 'primary');

    for (const ancestorId of getAncestorIds(nodeId, hierarchyIndex.parentByChild)) {
      markNodeFocusLevel(levels, visibleNodeIds, ancestorId, 'primary');
    }

    for (const descendantId of getDescendantIds(nodeId, hierarchyIndex.primaryChildrenByParent)) {
      markNodeFocusLevel(levels, visibleNodeIds, descendantId, 'primary');
    }

    const parentId = hierarchyIndex.parentByChild.get(nodeId);

    if (parentId) {
      markNodeFocusLevel(levels, visibleNodeIds, parentId, 'primary');

      for (const siblingId of hierarchyIndex.primaryChildrenByParent.get(parentId) ?? []) {
        markNodeFocusLevel(levels, visibleNodeIds, siblingId, 'context');
      }
    }

    for (const childId of hierarchyIndex.primaryChildrenByParent.get(nodeId) ?? []) {
      markNodeFocusLevel(levels, visibleNodeIds, childId, 'primary');
    }
  }

  const activeNodeIdSet = new Set(visibleActiveNodeIds);

  for (const edge of visibleEdges) {
    if (activeNodeIdSet.has(edge.from)) {
      markNodeFocusLevel(levels, visibleNodeIds, edge.to, 'context');
    }

    if (activeNodeIdSet.has(edge.to)) {
      markNodeFocusLevel(levels, visibleNodeIds, edge.from, 'context');
    }
  }

  return levels;
};

export const getGraphLayout = (nodes: PlanWorkstreamNode[], edges: PlanWorkstreamEdge[]) => {
  const nodesById = new Map(nodes.map(node => [node.id, node]));
  const orderById = new Map(nodes.map((node, index) => [node.id, index]));
  const childrenByParent = new Map<string, string[]>();
  const parentByChild = new Map<string, string>();
  const parentIds = new Set<string>();

  for (const edge of getHierarchyEdges(edges)) {
    if (!nodesById.has(edge.from) || !nodesById.has(edge.to)) {
      continue;
    }

    if (parentByChild.has(edge.to)) {
      continue;
    }

    parentByChild.set(edge.to, edge.from);
    childrenByParent.set(edge.from, [...(childrenByParent.get(edge.from) ?? []), edge.to]);
    parentIds.add(edge.to);
  }

  for (const [parentId, children] of childrenByParent) {
    childrenByParent.set(
      parentId,
      [...children].sort((left, right) => (orderById.get(left) ?? 0) - (orderById.get(right) ?? 0)),
    );
  }

  const positioned = new Map<string, PositionedNode>();
  const visited = new Set<string>();
  const columnWidth = 286;
  const nodeWidth = 228;
  const nodeHeight = 70;
  const rowGap = 92;
  const columnNodeGap = 24;
  let cursorY = 24;
  let maxDepth = 0;

  const placeNode = (nodeId: string, depth: number): number => {
    const node = nodesById.get(nodeId);

    if (!node || visited.has(nodeId)) {
      return cursorY;
    }

    visited.add(nodeId);
    maxDepth = Math.max(maxDepth, depth);

    const children = childrenByParent.get(nodeId) ?? [];
    let y = cursorY;

    if (children.length === 0) {
      cursorY += rowGap;
    } else {
      const childPositions = children.map(childId => placeNode(childId, depth + 1));
      y = (Math.min(...childPositions) + Math.max(...childPositions)) / 2;
    }

    positioned.set(nodeId, {
      ...node,
      height: nodeHeight,
      width: nodeWidth,
      x: 24 + depth * columnWidth,
      y,
    });

    return y;
  };

  if (nodesById.has(rootNodeId)) {
    placeNode(rootNodeId, 0);
  }

  for (const node of nodes) {
    if (!visited.has(node.id) && !parentIds.has(node.id)) {
      placeNode(node.id, node.kind === 'candidate' ? 4 : 2);
    }
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      placeNode(node.id, node.kind === 'candidate' ? 4 : 2);
    }
  }

  const nodesByColumn = new Map<number, PositionedNode[]>();

  for (const node of positioned.values()) {
    nodesByColumn.set(node.x, [...(nodesByColumn.get(node.x) ?? []), node]);
  }

  for (const columnNodes of nodesByColumn.values()) {
    let nextY = 24;

    for (const node of columnNodes.sort((left, right) => left.y - right.y)) {
      if (node.y < nextY) {
        node.y = nextY;
      }

      nextY = node.y + node.height + columnNodeGap;
    }
  }

  const positionedNodes = [...positioned.values()];
  const contentHeight = Math.max(...positionedNodes.map(node => node.y + node.height), cursorY);

  return {
    height: Math.max(contentHeight + 24, 720),
    nodes: positionedNodes,
    positioned,
    width: 48 + (maxDepth + 1) * columnWidth,
  };
};
