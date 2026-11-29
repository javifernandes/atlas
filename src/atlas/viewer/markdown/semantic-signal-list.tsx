import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';
import { cn } from '@/lib/classes';
import {
  semanticSignalClassName,
  semanticSignalLabel,
  type SemanticSignal,
} from './semantic-signals';
import { type MarkdownRenderContext } from './markdown-references';
import { renderMarkdownInline } from './render-markdown';

export const SemanticSignalList = ({
  markdownContext,
  nodesById,
  onOpenFull,
  showKind = true,
  signals,
}: {
  markdownContext: MarkdownRenderContext;
  nodesById: Map<string, PlanWorkstreamNode>;
  onOpenFull: (nodeId: string) => void;
  showKind?: boolean;
  signals: SemanticSignal[];
}) =>
  signals.length === 0 ? null : (
    <div className='divide-y divide-border/70'>
      {signals.slice(0, 6).map(signal => {
        const sourceNode = nodesById.get(signal.sourceNodeId);
        const sourceContext: MarkdownRenderContext = {
          ...markdownContext,
          sourceNode: sourceNode ?? markdownContext.sourceNode,
        };

        return (
          <div
            key={signal.id}
            data-evolution-row
            className='px-4 py-3 transition-colors hover:bg-muted/35'
          >
            <div className='mb-1.5 flex flex-wrap items-center gap-2'>
              {showKind ? (
                <span
                  className={cn(
                    'rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase',
                    semanticSignalClassName(signal.kind),
                  )}
                >
                  {semanticSignalLabel(signal.kind)}
                </span>
              ) : null}
              {sourceNode ? (
                <>
                  <span className='rounded border border-border/70 bg-card/70 px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground'>
                    {sourceNode.kind}
                  </span>
                  <button
                    type='button'
                    className='min-w-0 truncate text-left text-[11px] text-muted-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors hover:text-foreground'
                    title={sourceNode.path ?? sourceNode.semanticId}
                    onClick={() => onOpenFull(sourceNode.id)}
                  >
                    <PlanTitle node={sourceNode} titleClassName='truncate' />
                  </button>
                </>
              ) : null}
            </div>
            {signal.body ? (
              <p className='text-xs leading-5 text-muted-foreground'>
                {renderMarkdownInline(signal.body, sourceContext)}
              </p>
            ) : null}
            {signal.possible ? (
              <p className='mt-1.5 text-xs leading-5 text-muted-foreground'>
                <span className='font-medium text-foreground'>Possible: </span>
                {renderMarkdownInline(signal.possible, sourceContext)}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
