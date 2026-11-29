import type {
  PlanRelationKind,
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';

export type RelationDirection = 'both' | 'in' | 'out';

export const relationDotClassName = (kind: PlanRelationKind) => {
  switch (kind) {
    case 'candidate':
      return 'bg-amber-400';
    case 'contains':
      return 'bg-zinc-300';
    case 'type-of':
      return 'bg-cyan-400';
    case 'follow-up':
      return 'bg-emerald-400';
    case 'related':
      return 'bg-sky-400';
    case 'shaped-by':
      return 'bg-fuchsia-400';
    case 'supports':
      return 'bg-indigo-400';
    case 'advances':
      return 'bg-rose-400';
  }
};

export const relationLabel = (kind: PlanRelationKind, direction: RelationDirection) => {
  if (kind === 'type-of') {
    return direction === 'in' ? 'types' : 'type of';
  }

  if (kind === 'supports') {
    if (direction === 'both') {
      return 'mutual support';
    }

    return direction === 'in' ? 'supported by' : 'supports';
  }

  if (kind === 'advances') {
    return direction === 'in' ? 'advanced by' : 'advances';
  }

  if (kind === 'shaped-by') {
    return direction === 'in' ? 'shapes' : 'shaped by';
  }

  if (kind === 'contains') {
    return direction === 'in' ? 'contained by' : 'contains';
  }

  if (kind === 'follow-up') {
    return direction === 'in' ? 'follows up' : 'follow-up';
  }

  return kind;
};

export const isHierarchyRelation = (kind: PlanRelationKind) =>
  kind === 'contains' || kind === 'candidate' || kind === 'shaped-by';

type DrawerRelation = {
  direction: RelationDirection;
  id: string;
  kind: PlanRelationKind;
  otherNodeId: string;
};

export const mergeDrawerRelations = (
  nodeId: string,
  incoming: PlanWorkstreamEdge[],
  outgoing: PlanWorkstreamEdge[],
) => {
  const hierarchy: DrawerRelation[] = [];
  const relationsByKey = new Map<string, DrawerRelation>();

  for (const edge of [...outgoing, ...incoming]) {
    const direction = edge.from === nodeId ? 'out' : 'in';
    const otherNodeId = direction === 'out' ? edge.to : edge.from;

    if (isHierarchyRelation(edge.kind)) {
      hierarchy.push({
        direction,
        id: `${edge.id}:${direction}`,
        kind: edge.kind,
        otherNodeId,
      });
      continue;
    }

    const key = `${edge.kind}:${otherNodeId}`;
    const existing = relationsByKey.get(key);

    if (existing) {
      relationsByKey.set(key, {
        ...existing,
        direction: existing.direction === direction ? direction : 'both',
      });
      continue;
    }

    relationsByKey.set(key, {
      direction,
      id: key,
      kind: edge.kind,
      otherNodeId,
    });
  }

  return {
    hierarchy,
    relations: [...relationsByKey.values()],
  };
};

export const RelationList = ({
  nodesById,
  onSelect,
  relations,
}: {
  nodesById: Map<string, PlanWorkstreamNode>;
  onSelect: (nodeId: string) => void;
  relations: DrawerRelation[];
}) =>
  relations.length === 0 ? (
    <p className='text-xs text-muted-foreground'>None</p>
  ) : (
    <div className='flex flex-wrap gap-2'>
      {relations.slice(0, 10).map(relation => {
        const otherNode = nodesById.get(relation.otherNodeId);
        const label = relationLabel(relation.kind, relation.direction);

        return (
          <button
            key={relation.id}
            type='button'
            className='inline-flex max-w-full items-center gap-2 rounded-md border border-border/70 bg-background/65 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground'
            onClick={() => onSelect(relation.otherNodeId)}
          >
            <span
              className={cn('size-1.5 shrink-0 rounded-full', relationDotClassName(relation.kind))}
            />
            <span className='font-mono'>{label}</span>
            {otherNode ? (
              <PlanTitle node={otherNode} titleClassName='truncate' />
            ) : (
              <span className='truncate'>{relation.otherNodeId}</span>
            )}
          </button>
        );
      })}
    </div>
  );

export const getContextHierarchyRelations = (relations: DrawerRelation[]) =>
  relations.filter(relation => {
    if (relation.kind === 'contains') {
      return false;
    }

    if (relation.kind === 'shaped-by') {
      return false;
    }

    return true;
  });
