export type AtlasTopologyEdge = {
  id: string;
  from: string;
  to: string;
  kind: 'contains' | 'follow-up' | 'related' | 'shaped-by' | 'supports' | 'type-of';
};

type AtlasTopologyRows = {
  items: Array<{ id: string; parentId: string | null }>;
  plans: Array<{ id: string; parentPlanId: string | null }>;
  shapingBindings: Array<{ id: string; itemId: string; planId: string }>;
  supportBindings: Array<{
    id: string;
    sourceItemId: string;
    targetItemId: string;
  }>;
  typeBindings: Array<{
    id: string;
    sourceItemId: string;
    targetItemId: string;
  }>;
  planRelationBindings: Array<{
    id: string;
    sourcePlanId: string;
    targetPlanId: string;
    kind: 'follow-up' | 'related';
  }>;
};

const rootNodeId = 'root:planning';

const hasContainmentPath = (
  descendantId: string,
  ancestorId: string,
  parentByItemId: Map<string, string | null>,
) => {
  const visited = new Set<string>();
  let currentId: string | null = descendantId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const parentId: string | null = parentByItemId.get(currentId) ?? null;

    if (parentId === ancestorId) {
      return true;
    }

    currentId = parentId;
  }

  return false;
};

export const projectAtlasTopology = ({
  items,
  plans,
  shapingBindings,
  supportBindings,
  typeBindings,
  planRelationBindings,
}: AtlasTopologyRows): AtlasTopologyEdge[] => {
  const itemIds = new Set(items.map(item => item.id));
  const parentByItemId = new Map(
    items.map(item => [item.id, item.parentId && itemIds.has(item.parentId) ? item.parentId : null]),
  );
  const referencedPlanIds = new Set(shapingBindings.map(binding => binding.planId));
  const visiblePlanIds = new Set(
    plans.filter(plan => referencedPlanIds.has(plan.id)).map(plan => plan.id),
  );
  const edges: AtlasTopologyEdge[] = [];
  const edgeIds = new Set<string>();
  const addEdge = (edge: AtlasTopologyEdge) => {
    if (!edgeIds.has(edge.id)) {
      edgeIds.add(edge.id);
      edges.push(edge);
    }
  };

  for (const item of items) {
    const parentId = parentByItemId.get(item.id) ?? null;
    addEdge({
      id: `${parentId ?? rootNodeId}->${item.id}:contains`,
      from: parentId ?? rootNodeId,
      to: item.id,
      kind: 'contains',
    });
  }

  for (const binding of shapingBindings) {
    const hiddenByDescendant = shapingBindings.some(
      candidate =>
        candidate.id !== binding.id &&
        candidate.planId === binding.planId &&
        hasContainmentPath(candidate.itemId, binding.itemId, parentByItemId),
    );

    if (!hiddenByDescendant && itemIds.has(binding.itemId) && visiblePlanIds.has(binding.planId)) {
      addEdge({
        id: binding.id,
        from: binding.itemId,
        to: binding.planId,
        kind: 'shaped-by',
      });
    }
  }

  for (const binding of supportBindings) {
    const isRedundant =
      hasContainmentPath(binding.sourceItemId, binding.targetItemId, parentByItemId) ||
      hasContainmentPath(binding.targetItemId, binding.sourceItemId, parentByItemId);

    if (
      !isRedundant &&
      itemIds.has(binding.sourceItemId) &&
      itemIds.has(binding.targetItemId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourceItemId,
        to: binding.targetItemId,
        kind: 'supports',
      });
    }
  }

  for (const binding of typeBindings) {
    if (
      binding.sourceItemId !== binding.targetItemId &&
      itemIds.has(binding.sourceItemId) &&
      itemIds.has(binding.targetItemId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourceItemId,
        to: binding.targetItemId,
        kind: 'type-of',
      });
    }
  }

  for (const plan of plans) {
    if (
      visiblePlanIds.has(plan.id) &&
      plan.parentPlanId &&
      visiblePlanIds.has(plan.parentPlanId)
    ) {
      addEdge({
        id: `${plan.parentPlanId}->${plan.id}:contains`,
        from: plan.parentPlanId,
        to: plan.id,
        kind: 'contains',
      });
    }
  }

  for (const binding of planRelationBindings) {
    if (
      visiblePlanIds.has(binding.sourcePlanId) &&
      visiblePlanIds.has(binding.targetPlanId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourcePlanId,
        to: binding.targetPlanId,
        kind: binding.kind,
      });
    }
  }

  return edges;
};
