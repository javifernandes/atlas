import type {
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import {
  allStatuses,
  getEvolutionStage,
} from '../detail/detail-evolution';
import { isHierarchyRelation } from '../detail/detail-relations';
import { getDescendantIds } from '../map/map-hierarchy';

export type BoardColumnKey = 'later' | 'next' | 'now' | 'past';

const getBoardColumnKey = (node: PlanWorkstreamNode): BoardColumnKey => {
  if (node.statusGroup === 'done') {
    return 'past';
  }

  if (node.statusGroup === 'next') {
    return 'next';
  }

  return getEvolutionStage(node) === 'future' ? 'later' : 'now';
};

const sortBoardNodes = (nodes: PlanWorkstreamNode[]) =>
  [...nodes].sort((left, right) => {
    const statusDelta =
      allStatuses.indexOf(left.statusGroup) - allStatuses.indexOf(right.statusGroup);

    if (statusDelta !== 0) {
      return statusDelta;
    }

    const kindDelta = left.kind.localeCompare(right.kind);

    if (kindDelta !== 0) {
      return kindDelta;
    }

    return left.shortTitle.localeCompare(right.shortTitle);
  });

const getProjectScopeNodeIds = (
  projectId: string,
  nodes: PlanWorkstreamNode[],
  edges: PlanWorkstreamEdge[],
) => {
  const nodeIds = new Set(nodes.map(node => node.id));
  const childrenByParent = new Map<string, string[]>();

  for (const edge of edges) {
    if (!isHierarchyRelation(edge.kind) || !nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      continue;
    }

    childrenByParent.set(edge.from, [...(childrenByParent.get(edge.from) ?? []), edge.to]);
  }

  return new Set([projectId, ...getDescendantIds(projectId, childrenByParent)]);
};

export const getProjectMembershipsByNodeId = (
  projects: PlanWorkstreamNode[],
  nodes: PlanWorkstreamNode[],
  edges: PlanWorkstreamEdge[],
) => {
  const membershipsByNodeId = new Map<string, PlanWorkstreamNode[]>();

  for (const project of projects) {
    for (const nodeId of getProjectScopeNodeIds(project.id, nodes, edges)) {
      membershipsByNodeId.set(nodeId, [
        ...(membershipsByNodeId.get(nodeId) ?? []),
        project,
      ]);
    }
  }

  return membershipsByNodeId;
};

export const buildBoardColumns = (
  nodes: PlanWorkstreamNode[],
  edges: PlanWorkstreamEdge[],
  projectId: string,
) => {
  const scope = projectId ? getProjectScopeNodeIds(projectId, nodes, edges) : null;
  const plans = sortBoardNodes(
    nodes.filter(node => node.kind === 'plan' && (!scope || scope.has(node.id))),
  );
  const columns: Record<BoardColumnKey, PlanWorkstreamNode[]> = {
    later: [],
    next: [],
    now: [],
    past: [],
  };

  for (const plan of plans) {
    columns[getBoardColumnKey(plan)].push(plan);
  }

  return columns;
};
