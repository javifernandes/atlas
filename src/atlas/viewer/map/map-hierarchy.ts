import type {
  PlanRelationKind,
  PlanStatusGroup,
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { isHierarchyRelation } from '../detail/detail-relations';

export const rootNodeId = 'root:planning';

const hierarchyRelationPriority: Record<
  Extract<PlanRelationKind, 'contains' | 'candidate' | 'shaped-by'>,
  number
> = {
  contains: 0,
  candidate: 1,
  'shaped-by': 2,
};

export const getHierarchyEdges = (edges: PlanWorkstreamEdge[]) =>
  edges
    .filter(edge => isHierarchyRelation(edge.kind))
    .sort((left, right) => {
      const leftPriority =
        left.kind === 'contains' || left.kind === 'candidate' || left.kind === 'shaped-by'
          ? hierarchyRelationPriority[left.kind]
          : 99;
      const rightPriority =
        right.kind === 'contains' || right.kind === 'candidate' || right.kind === 'shaped-by'
          ? hierarchyRelationPriority[right.kind]
          : 99;

      return leftPriority - rightPriority;
    });

export type HierarchyIndex = {
  parentByChild: Map<string, string>;
  primaryChildrenByParent: Map<string, string[]>;
};

export const getHierarchyIndex = (
  nodes: PlanWorkstreamNode[],
  edges: PlanWorkstreamEdge[],
): HierarchyIndex => {
  const nodeIds = new Set(nodes.map(node => node.id));
  const parentByChild = new Map<string, string>();
  const primaryChildrenByParent = new Map<string, string[]>();

  for (const edge of getHierarchyEdges(edges)) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      continue;
    }

    if (!parentByChild.has(edge.to)) {
      parentByChild.set(edge.to, edge.from);
      primaryChildrenByParent.set(edge.from, [
        ...(primaryChildrenByParent.get(edge.from) ?? []),
        edge.to,
      ]);
    }
  }

  return { parentByChild, primaryChildrenByParent };
};

export const getAncestorIds = (nodeId: string, parentByChild: Map<string, string>) => {
  const ancestorIds: string[] = [];
  let currentId = nodeId;

  while (parentByChild.has(currentId)) {
    const parentId = parentByChild.get(currentId);

    if (!parentId || ancestorIds.includes(parentId)) {
      break;
    }

    ancestorIds.push(parentId);
    currentId = parentId;
  }

  return ancestorIds;
};

export const getDescendantIds = (nodeId: string, childrenByParent: Map<string, string[]>) => {
  const descendantIds: string[] = [];
  const pendingIds = [...(childrenByParent.get(nodeId) ?? [])];

  while (pendingIds.length > 0) {
    const descendantId = pendingIds.shift();

    if (!descendantId || descendantIds.includes(descendantId)) {
      continue;
    }

    descendantIds.push(descendantId);
    pendingIds.push(...(childrenByParent.get(descendantId) ?? []));
  }

  return descendantIds;
};

export const getInitialExpandedNodeIds = (nodes: PlanWorkstreamNode[], edges: PlanWorkstreamEdge[]) => {
  const { primaryChildrenByParent } = getHierarchyIndex(nodes, edges);
  const expandedIds = new Set<string>([rootNodeId]);

  if (!primaryChildrenByParent.has(rootNodeId) && nodes.length > 0) {
    expandedIds.add(nodes[0]?.id ?? rootNodeId);
  }

  return expandedIds;
};

export const getStatusVisibleNodeIds = (
  nodes: PlanWorkstreamNode[],
  edges: PlanWorkstreamEdge[],
  statuses: PlanStatusGroup[],
) => {
  const directMatches = nodes.filter(node => {
    if (!statuses.includes(node.statusGroup)) {
      return false;
    }

    return true;
  });
  const visibleIds = new Set(directMatches.map(node => node.id));
  let changed = true;

  while (changed) {
    changed = false;

    for (const edge of edges) {
      if (visibleIds.has(edge.to) && !visibleIds.has(edge.from)) {
        visibleIds.add(edge.from);
        changed = true;
      }
    }
  }

  return visibleIds;
};

export const getExpandedVisibleNodeIds = (
  nodes: PlanWorkstreamNode[],
  statusVisibleIds: Set<string>,
  parentByChild: Map<string, string>,
  expandedNodeIds: Set<string>,
) => {
  const visibleIds = new Set<string>();

  for (const node of nodes) {
    if (!statusVisibleIds.has(node.id)) {
      continue;
    }

    const isVisible = getAncestorIds(node.id, parentByChild).every(ancestorId =>
      expandedNodeIds.has(ancestorId),
    );

    if (isVisible) {
      visibleIds.add(node.id);
    }
  }

  return visibleIds;
};
