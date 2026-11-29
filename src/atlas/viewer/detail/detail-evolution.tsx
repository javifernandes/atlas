import { type ReactNode } from 'react';
import { ScrollableOverflow } from '@/components/scrollable-overflow';
import type {
  PlanRelationKind,
  PlanStatusGroup,
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { normalizeSearchValue } from '../explorer-presentation';
import { type MarkdownRenderContext } from '../markdown/markdown-references';
import { ShapeContentSummary } from '../markdown/render-markdown';

type EvolutionRole =
  | 'child'
  | 'follow-up'
  | 'related'
  | 'shaped-by'
  | 'shapes'
  | 'supported-by'
  | 'supports';

type EvolutionStage = 'future' | 'now' | 'past';

type EvolutionEntry = {
  node: PlanWorkstreamNode;
  relationKind: PlanRelationKind;
  roles: EvolutionRole[];
  stage: EvolutionStage;
};

export const allStatuses: PlanStatusGroup[] = [
  'current',
  'next',
  'backlog',
  'research',
  'done',
  'unmaterialized',
];

export const getEvolutionStage = (node: PlanWorkstreamNode): EvolutionStage => {
  if (node.statusGroup === 'done') {
    return 'past';
  }

  if (
    node.statusGroup === 'next' ||
    node.statusGroup === 'backlog' ||
    node.statusGroup === 'research' ||
    node.statusGroup === 'unmaterialized' ||
    node.status === 'idea' ||
    node.horizon === 'later'
  ) {
    return 'future';
  }

  return 'now';
};

const isTemporalEvolutionItem = (node: PlanWorkstreamNode) => node.kind === 'plan';

export const getEvolutionEntries = (
  nodeId: string,
  edges: PlanWorkstreamEdge[],
  nodesById: Map<string, PlanWorkstreamNode>,
) => {
  const sourceNode = nodesById.get(nodeId);
  const ancestorNodeIds = new Set(
    getNodeBreadcrumb(nodeId, edges, nodesById).map(ancestor => ancestor.id),
  );
  const entriesByNodeId = new Map<string, EvolutionEntry>();
  const addEntry = (targetNodeId: string, role: EvolutionRole, relationKind: PlanRelationKind) => {
    const targetNode = nodesById.get(targetNodeId);

    if (
      !targetNode ||
      !isTemporalEvolutionItem(targetNode) ||
      targetNode.id === nodeId ||
      ancestorNodeIds.has(targetNode.id)
    ) {
      return;
    }

    if (
      sourceNode &&
      targetNode.kind === 'plan' &&
      normalizeSearchValue(targetNode.shortTitle) === normalizeSearchValue(sourceNode.shortTitle)
    ) {
      return;
    }

    const existingEntry = entriesByNodeId.get(targetNode.id);

    if (existingEntry) {
      if (!existingEntry.roles.includes(role)) {
        existingEntry.roles.push(role);
      }

      return;
    }

    entriesByNodeId.set(targetNode.id, {
      node: targetNode,
      relationKind,
      roles: [role],
      stage: getEvolutionStage(targetNode),
    });
  };

  for (const edge of edges) {
    if (edge.from === nodeId) {
      // Evolution is a local work lens. Broad context such as supports/related stays in the map
      // and drawer relation lists so this board can expose children, shaping work, and holes.
      if (edge.kind === 'contains') {
        addEntry(edge.to, 'child', edge.kind);
      } else if (sourceNode?.kind === 'plan' && edge.kind === 'follow-up') {
        addEntry(edge.to, 'follow-up', edge.kind);
      } else if (edge.kind === 'shaped-by') {
        addEntry(edge.to, 'shaped-by', edge.kind);
      }
    }

    if (edge.to === nodeId) {
      if (edge.kind === 'shaped-by') {
        addEntry(edge.from, 'shapes', edge.kind);
      }
    }
  }

  return [...entriesByNodeId.values()].sort((left, right) => {
    const stageOrder: Record<EvolutionStage, number> = { past: 0, now: 1, future: 2 };
    const stageDelta = stageOrder[left.stage] - stageOrder[right.stage];

    if (stageDelta !== 0) {
      return stageDelta;
    }

    const statusDelta =
      allStatuses.indexOf(left.node.statusGroup) - allStatuses.indexOf(right.node.statusGroup);

    if (statusDelta !== 0) {
      return statusDelta;
    }

    return left.node.shortTitle.localeCompare(right.node.shortTitle);
  });
};

export const getPackageEvolutionEntries = (
  packageNodeId: string,
  edges: PlanWorkstreamEdge[],
  nodesById: Map<string, PlanWorkstreamNode>,
) => {
  const descendantNodeIds = new Set<string>();
  const pendingNodeIds = [packageNodeId];

  while (pendingNodeIds.length > 0) {
    const currentNodeId = pendingNodeIds.shift();
    if (!currentNodeId) continue;

    for (const edge of edges) {
      if (edge.kind !== 'contains' || edge.from !== currentNodeId) continue;
      if (descendantNodeIds.has(edge.to)) continue;

      descendantNodeIds.add(edge.to);
      pendingNodeIds.push(edge.to);
    }
  }

  const entriesByPlanId = new Map<string, EvolutionEntry>();

  for (const subjectNodeId of [packageNodeId, ...descendantNodeIds]) {
    for (const entry of getEvolutionEntries(subjectNodeId, edges, nodesById)) {
      if (entry.node.kind !== 'plan') continue;

      const existingEntry = entriesByPlanId.get(entry.node.id);
      if (!existingEntry) {
        entriesByPlanId.set(entry.node.id, entry);
        continue;
      }

      for (const role of entry.roles) {
        if (!existingEntry.roles.includes(role)) existingEntry.roles.push(role);
      }
    }
  }

  return [...entriesByPlanId.values()];
};

export const getNodeBreadcrumb = (
  nodeId: string,
  edges: PlanWorkstreamEdge[],
  nodesById: Map<string, PlanWorkstreamNode>,
) => {
  const breadcrumb: PlanWorkstreamNode[] = [];
  const visitedNodeIds = new Set<string>();
  let currentNodeId = nodeId;

  while (!visitedNodeIds.has(currentNodeId)) {
    visitedNodeIds.add(currentNodeId);
    const parentEdge = edges.find(edge => edge.kind === 'contains' && edge.to === currentNodeId);

    if (!parentEdge) {
      break;
    }

    const parentNode = nodesById.get(parentEdge.from);

    if (!parentNode || parentNode.kind === 'root') {
      break;
    }

    breadcrumb.unshift(parentNode);
    currentNodeId = parentNode.id;
  }

  return breadcrumb;
};

export const EvolutionEntryList = ({
  entries,
  markdownContext,
  onOpenFull,
}: {
  entries: EvolutionEntry[];
  markdownContext: MarkdownRenderContext;
  onOpenFull: (nodeId: string) => void;
}) =>
  entries.length === 0 ? null : (
    <div className='divide-y divide-border/70'>
      {entries.map(entry => {
        const entryMarkdownContext = {
          ...markdownContext,
          sourceNode: entry.node,
        };

        return (
          <div
            key={entry.node.id}
            data-evolution-row
            className='grid gap-2 px-4 py-3 text-left transition-colors hover:bg-muted/35'
          >
            <button
              type='button'
              className='line-clamp-2 text-left text-sm font-medium text-foreground transition-colors hover:text-sky-300'
              onClick={() => onOpenFull(entry.node.id)}
            >
              <PlanTitle node={entry.node} titleClassName='line-clamp-2' />
            </button>
            {entry.node.summary ? (
              <ShapeContentSummary
                className='line-clamp-2 text-xs leading-5 text-muted-foreground'
                context={entryMarkdownContext}
                text={entry.node.summary}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );

export const EvolutionBoardColumn = ({
  children,
  count,
  countNoun = 'item',
  subtitle,
  title,
}: {
  children: ReactNode;
  count: number;
  countNoun?: string;
  subtitle: string;
  title: string;
}) => {
  const countLabel = `${count} ${count === 1 ? countNoun : `${countNoun}s`}`;

  return (
    <section className='flex min-h-[220px] flex-col border-border/70 lg:min-h-0 lg:border-l lg:first:border-l-0'>
      <header className='shrink-0 px-4 pb-3 text-center' title={`${subtitle} ${countLabel}.`}>
        <h3 className='font-mono text-xs uppercase text-foreground'>{title}</h3>
      </header>
      <ScrollableOverflow
        axis='vertical'
        className='min-h-0 flex-1'
        contentClassName='[&>div+div]:border-t [&>div+div]:border-border/70'
        itemSelector='[data-evolution-row]'
        viewportClassName='h-full lg:overflow-y-auto'
      >
        {count > 0 ? children : null}
      </ScrollableOverflow>
    </section>
  );
};
