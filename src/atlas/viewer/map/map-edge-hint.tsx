import { ArrowRight } from 'lucide-react';
import type { PlanRelationKind, PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { cn } from '@/lib/classes';
import { relationDotClassName, relationLabel, type RelationDirection } from '../detail/detail-relations';
import { PlanTitle } from '../plan-title';

export const MapEdgeHint = ({
  kind,
  direction,
  position,
  target,
  onKeepOpen,
  onDismiss,
  onSelect,
}: {
  kind: PlanRelationKind;
  direction: RelationDirection;
  position: { left: number; top: number };
  target: PlanWorkstreamNode;
  onKeepOpen: () => void;
  onDismiss: () => void;
  onSelect: () => void;
}) => (
  <div
    className='pointer-events-auto fixed z-[70] max-w-[min(240px,calc(100vw-2rem))] rounded-full bg-background/72 px-2.5 py-1.5 text-xs shadow-[0_18px_54px_-34px_rgba(0,0,0,0.9)] backdrop-blur-xl'
    style={{
      left: position.left,
      top: position.top,
    }}
    onMouseEnter={onKeepOpen}
    onMouseLeave={onDismiss}
  >
    <button
      type='button'
      className='group flex min-w-0 max-w-full items-center gap-2 text-left transition-colors hover:text-sky-300'
      onClick={onSelect}
    >
      <span className='inline-flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground'>
        <span className={cn('size-1.5 rounded-full', relationDotClassName(kind))} />
        {relationLabel(kind, direction)}
      </span>
      <ArrowRight className='size-3 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-sky-300' />
      <span className='min-w-0 truncate font-medium text-foreground transition-colors group-hover:text-sky-300'>
        <PlanTitle node={target} titleClassName='truncate' />
      </span>
    </button>
  </div>
);
