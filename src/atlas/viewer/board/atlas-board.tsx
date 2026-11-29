import { Fragment } from 'react';
import type {
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import { Select } from '@/components/ui/select';
import {
  EvolutionBoardColumn,
  getNodeBreadcrumb,
} from '../detail/detail-evolution';
import { statusDotClassName } from '../explorer-presentation';
import { type MarkdownRenderContext } from '../markdown/markdown-references';
import { ShapeContentSummary } from '../markdown/render-markdown';
import { type BoardColumnKey } from './board-model';

const GlobalBoardNodeCard = ({
  breadcrumb,
  markdownContext,
  node,
  onOpenFull,
  registerNode,
  selected,
}: {
  breadcrumb: PlanWorkstreamNode[];
  markdownContext: MarkdownRenderContext;
  node: PlanWorkstreamNode;
  onOpenFull: (nodeId: string) => void;
  registerNode: (nodeId: string, element: HTMLElement | null) => void;
  selected: boolean;
}) => {
  const nodeMarkdownContext = {
    ...markdownContext,
    sourceNode: node,
  };

  return (
    <article
      ref={element => registerNode(node.id, element)}
      data-board-node-id={node.id}
      className={cn(
        'grid gap-2 px-3 py-3 text-left transition-[background-color,box-shadow] hover:bg-muted/35',
        selected && 'bg-primary/10',
      )}
    >
      <div className='flex min-w-0 items-center gap-2'>
        <span className={cn('size-1.5 rounded-full', statusDotClassName(node.statusGroup))} />
        <span className='font-mono text-[10px] uppercase text-muted-foreground'>{node.kind}</span>
      </div>

      {breadcrumb.length > 0 ? (
        <div className='flex min-w-0 items-center gap-1 overflow-hidden text-[10px] text-muted-foreground/80'>
          {breadcrumb.slice(-3).map((crumb, crumbIndex) => (
            <Fragment key={crumb.id}>
              {crumbIndex > 0 ? <span className='text-muted-foreground/45'>/</span> : null}
              <PlanTitle node={crumb} titleClassName='truncate' />
            </Fragment>
          ))}
        </div>
      ) : null}

      <button
        type='button'
        className='line-clamp-2 text-left text-sm font-medium leading-snug text-foreground transition-colors hover:text-sky-300'
        onClick={() => onOpenFull(node.id)}
      >
        <PlanTitle node={node} titleClassName='line-clamp-2' />
      </button>

      {node.summary ? (
        <ShapeContentSummary
          className='line-clamp-3 text-xs leading-5 text-muted-foreground'
          context={nodeMarkdownContext}
          text={node.summary}
        />
      ) : null}
    </article>
  );
};

const GlobalBoardNodeList = ({
  markdownContext,
  nodes,
  nodesById,
  onOpenFull,
  registerNode,
  selectedNodeId,
  snapshotEdges,
}: {
  markdownContext: MarkdownRenderContext;
  nodes: PlanWorkstreamNode[];
  nodesById: Map<string, PlanWorkstreamNode>;
  onOpenFull: (nodeId: string) => void;
  registerNode: (nodeId: string, element: HTMLElement | null) => void;
  selectedNodeId: string | null;
  snapshotEdges: PlanWorkstreamEdge[];
}) =>
  nodes.length === 0 ? null : (
    <div
      className='divide-y divide-border/55'
      data-board-node-list
      role='list'
    >
      {nodes.map(node => (
        <div key={node.id} role='listitem'>
          <GlobalBoardNodeCard
            breadcrumb={getNodeBreadcrumb(node.id, snapshotEdges, nodesById)}
            markdownContext={markdownContext}
            node={node}
            onOpenFull={onOpenFull}
            registerNode={registerNode}
            selected={node.id === selectedNodeId}
          />
        </div>
      ))}
    </div>
  );

export const GlobalAtlasBoard = ({
  columns,
  markdownContext,
  nodesById,
  onOpenFull,
  onProjectChange,
  onShowHistoryChange,
  projects,
  registerNode,
  selectedProjectId,
  selectedNodeId,
  showHistory,
  snapshotEdges,
}: {
  columns: Record<BoardColumnKey, PlanWorkstreamNode[]>;
  markdownContext: MarkdownRenderContext;
  nodesById: Map<string, PlanWorkstreamNode>;
  onOpenFull: (nodeId: string) => void;
  onProjectChange: (projectId: string) => void;
  onShowHistoryChange: (showHistory: boolean) => void;
  projects: PlanWorkstreamNode[];
  registerNode: (nodeId: string, element: HTMLElement | null) => void;
  selectedProjectId: string;
  selectedNodeId: string | null;
  showHistory: boolean;
  snapshotEdges: PlanWorkstreamEdge[];
}) => (
  <section className='absolute inset-0 overflow-hidden bg-background/95 bg-[radial-gradient(circle_at_1px_1px,rgba(113,113,122,0.18)_1px,transparent_0)] [background-size:24px_24px]'>
    <div className='pointer-events-auto absolute right-4 top-[72px] z-30 flex items-center gap-2 lg:top-4'>
      {projects.length > 0 ? (
        <div className='w-52 rounded-lg border border-border/70 bg-background/78 shadow-lg backdrop-blur-xl transition-colors focus-within:border-primary/45'>
          <Select
            compact
            label='Filter board by project'
            onChange={onProjectChange}
            options={[
              { label: 'All projects', value: '' },
              ...projects.map(project => ({ label: project.shortTitle, value: project.id })),
            ]}
            value={selectedProjectId}
          />
        </div>
      ) : null}
      <button
        type='button'
        className='h-10 rounded-lg border border-border/70 bg-background/78 px-3 text-xs font-medium text-muted-foreground shadow-lg backdrop-blur-xl transition-colors hover:border-primary/45 hover:text-foreground'
        onClick={() => onShowHistoryChange(!showHistory)}
      >
        {showHistory ? 'Hide history' : 'Show history'}
      </button>
    </div>
    <div className='flex h-full min-h-0 flex-col px-4 pb-5 pt-40 sm:pt-36 lg:px-6 lg:pt-28'>
      <div
        className='min-h-0 flex-1 overflow-y-auto bg-background/45 p-4 backdrop-blur-sm lg:overflow-hidden'
        data-board-columns
      >
        <div
          className={cn(
            'grid min-h-full gap-4 lg:h-full lg:min-h-0 lg:gap-0',
            showHistory ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
          )}
        >
          {showHistory ? (
            <EvolutionBoardColumn
              count={columns.past.length}
              countNoun='plan'
              subtitle='Completed plans.'
              title='Past'
            >
              <GlobalBoardNodeList
                markdownContext={markdownContext}
                nodes={columns.past}
                nodesById={nodesById}
                onOpenFull={onOpenFull}
                registerNode={registerNode}
                selectedNodeId={selectedNodeId}
                snapshotEdges={snapshotEdges}
              />
            </EvolutionBoardColumn>
          ) : null}

          <EvolutionBoardColumn
            count={columns.now.length}
            countNoun='plan'
            subtitle='Plans currently in progress.'
            title='Now'
          >
            <GlobalBoardNodeList
              markdownContext={markdownContext}
              nodes={columns.now}
              nodesById={nodesById}
              onOpenFull={onOpenFull}
              registerNode={registerNode}
              selectedNodeId={selectedNodeId}
              snapshotEdges={snapshotEdges}
            />
          </EvolutionBoardColumn>

          <EvolutionBoardColumn
            count={columns.next.length}
            countNoun='plan'
            subtitle='Plans promoted as next work.'
            title='Next'
          >
            <GlobalBoardNodeList
              markdownContext={markdownContext}
              nodes={columns.next}
              nodesById={nodesById}
              onOpenFull={onOpenFull}
              registerNode={registerNode}
              selectedNodeId={selectedNodeId}
              snapshotEdges={snapshotEdges}
            />
          </EvolutionBoardColumn>

          <EvolutionBoardColumn
            count={columns.later.length}
            countNoun='plan'
            subtitle='Deferred, backlog, and research plans.'
            title='Later'
          >
            <GlobalBoardNodeList
              markdownContext={markdownContext}
              nodes={columns.later}
              nodesById={nodesById}
              onOpenFull={onOpenFull}
              registerNode={registerNode}
              selectedNodeId={selectedNodeId}
              snapshotEdges={snapshotEdges}
            />
          </EvolutionBoardColumn>
        </div>
      </div>
    </div>
  </section>
);
