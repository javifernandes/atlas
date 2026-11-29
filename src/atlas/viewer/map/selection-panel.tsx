import {
  BookOpen,
  X,
} from 'lucide-react';
import { useMemo } from 'react';
import type {
  PlanWorkstreamEdge,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import { type SemanticSignal } from '../markdown/semantic-signals';
import {
  RelationList,
  mergeDrawerRelations,
} from '../detail/detail-relations';
import {
  IconButton,
  statusDotClassName,
} from '../explorer-presentation';
import {
  labelFromAtlasReference,
  resolveAtlasReferenceNode,
  type MarkdownRenderContext,
} from '../markdown/markdown-references';
import { ShapeContentSummary } from '../markdown/render-markdown';
import { SemanticSignalList } from '../markdown/semantic-signal-list';

const ExemplarList = ({
  exemplars,
  nodesBySemanticId,
  onSelect,
}: {
  exemplars: string[];
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onSelect: (nodeId: string) => void;
}) => (
  <div className='flex flex-wrap gap-2'>
    {exemplars.map(exemplar => {
      const target = resolveAtlasReferenceNode(exemplar, nodesBySemanticId);
      const label = target?.shortTitle ?? target?.title ?? labelFromAtlasReference(exemplar);

      return target ? (
        <button
          key={exemplar}
          type='button'
          className='inline-flex max-w-full items-center rounded-md border border-sky-300/30 bg-sky-300/10 px-2.5 py-1 text-left text-xs font-medium text-sky-300 transition-colors hover:border-sky-300/60 hover:bg-sky-300/15 hover:text-sky-200'
          title={target.semanticId ?? target.path}
          onClick={() => onSelect(target.id)}
        >
          <span className='truncate'>{label}</span>
        </button>
      ) : (
        <span
          key={exemplar}
          className='inline-flex max-w-full items-center rounded-md border border-dashed border-border/80 bg-background/45 px-2.5 py-1 text-xs text-muted-foreground'
          title={exemplar}
        >
          <span className='truncate'>{label}</span>
        </span>
      );
    })}
  </div>
);

export const SelectionPanel = ({
  incoming,
  node,
  nodesById,
  nodesByPath,
  nodesBySemanticId,
  onClose,
  onOpenFull,
  onSelect,
  outgoing,
  semanticSignals,
}: {
  incoming: PlanWorkstreamEdge[];
  node: PlanWorkstreamNode;
  nodesById: Map<string, PlanWorkstreamNode>;
  nodesByPath: Map<string, PlanWorkstreamNode>;
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onClose: () => void;
  onOpenFull: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
  outgoing: PlanWorkstreamEdge[];
  semanticSignals: SemanticSignal[];
}) => {
  const { hierarchy, relations } = mergeDrawerRelations(node.id, incoming, outgoing);
  const markdownContext = useMemo<MarkdownRenderContext>(
    () => ({
      nodesById,
      nodesByPath,
      nodesBySemanticId,
      onOpenFull,
      sourceNode: node,
    }),
    [node, nodesById, nodesByPath, nodesBySemanticId, onOpenFull],
  );
  const futureSignals = semanticSignals.filter(
    signal => signal.kind === 'future' || signal.kind === 'question',
  );
  const tensionSignals = semanticSignals.filter(signal => signal.kind === 'tension');
  const evolutionSignals = semanticSignals.filter(
    signal => signal.kind === 'decision' || signal.kind === 'evidence',
  );

  return (
    <aside className='pointer-events-auto absolute bottom-4 right-4 top-4 z-50 w-[min(400px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border/80 bg-card/90 shadow-2xl backdrop-blur-xl max-lg:bottom-3 max-lg:left-3 max-lg:right-3 max-lg:top-auto max-lg:h-[min(44vh,420px)] max-lg:w-auto'>
      <div className='flex h-full flex-col'>
        <div className='flex items-start gap-3 border-b border-border/70 px-4 py-3'>
          <div className='min-w-0 flex-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className={cn('size-2 rounded-full', statusDotClassName(node.statusGroup))} />
              <span className='font-mono text-xs uppercase text-muted-foreground'>{node.kind}</span>
              <span className='font-mono text-xs text-muted-foreground'>{node.status}</span>
            </div>
            <h2 className='mt-2 line-clamp-2 text-lg font-semibold leading-tight'>
              <PlanTitle node={node} titleClassName='line-clamp-2' />
            </h2>
          </div>
          <IconButton label='Clear selection' onClick={onClose}>
            <X className='size-4' />
          </IconButton>
        </div>

        <div className='min-h-0 flex-1 overflow-y-auto px-4 py-4'>
          {node.summary ? (
            <ShapeContentSummary
              className='text-sm leading-6'
              context={markdownContext}
              text={node.summary}
            />
          ) : null}

          {node.sourceFilePath || node.path ? (
            <button
              type='button'
              className='mt-4 inline-flex items-center gap-2 rounded-md border border-border/70 bg-background/70 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground'
              onClick={() => onOpenFull(node.id)}
            >
              <BookOpen className='size-3.5' />
              See full
            </button>
          ) : null}

          <div className='mt-5 grid gap-4'>
            {futureSignals.length > 0 ? (
              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Future</h3>
                <SemanticSignalList
                  markdownContext={markdownContext}
                  nodesById={nodesById}
                  onOpenFull={onOpenFull}
                  showKind={false}
                  signals={futureSignals}
                />
              </div>
            ) : null}

            {tensionSignals.length > 0 ? (
              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Tensions</h3>
                <SemanticSignalList
                  markdownContext={markdownContext}
                  nodesById={nodesById}
                  onOpenFull={onOpenFull}
                  showKind={false}
                  signals={tensionSignals}
                />
              </div>
            ) : null}

            {evolutionSignals.length > 0 ? (
              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Evolution</h3>
                <SemanticSignalList
                  markdownContext={markdownContext}
                  nodesById={nodesById}
                  onOpenFull={onOpenFull}
                  signals={evolutionSignals}
                />
              </div>
            ) : null}

            {node.exemplars?.length ? (
              <div className='grid gap-2'>
                <h3 className='font-mono text-xs uppercase text-muted-foreground'>Examples</h3>
                <ExemplarList
                  exemplars={node.exemplars}
                  nodesBySemanticId={nodesBySemanticId}
                  onSelect={onSelect}
                />
              </div>
            ) : null}

            <div className='grid gap-2'>
              <h3 className='font-mono text-xs uppercase text-muted-foreground'>Structure</h3>
              <RelationList nodesById={nodesById} onSelect={onSelect} relations={hierarchy} />
            </div>
            <div className='grid gap-2'>
              <h3 className='font-mono text-xs uppercase text-muted-foreground'>Relations</h3>
              <RelationList nodesById={nodesById} onSelect={onSelect} relations={relations} />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
