import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { PlanIdBadge } from '@/atlas/viewer/plan-title';

export const normalizeMetadataKey = (key: string) => key.replaceAll(/[^a-z0-9]/gi, '').toLowerCase();

const resolveSourceMetadataNode = (
  value: string,
  nodesByPath: Map<string, PlanWorkstreamNode>,
  nodesBySemanticId: Map<string, PlanWorkstreamNode>,
) => {
  const reference = value.trim().replace(/^['"]|['"]$/g, '');

  return (
    nodesByPath.get(reference) ??
    nodesBySemanticId.get(reference) ??
    (reference.startsWith('atlas:')
      ? nodesBySemanticId.get(reference.slice('atlas:'.length))
      : undefined) ??
    null
  );
};

export const SourceMetadataValue = ({
  nodesByPath,
  nodesBySemanticId,
  onOpenFull,
  value,
}: {
  nodesByPath: Map<string, PlanWorkstreamNode>;
  nodesBySemanticId: Map<string, PlanWorkstreamNode>;
  onOpenFull: (nodeId: string) => void;
  value: string;
}) => {
  const target = resolveSourceMetadataNode(value, nodesByPath, nodesBySemanticId);

  return target ? (
    <button
      type='button'
      className='inline-flex max-w-full items-baseline gap-2 text-left text-foreground/80 transition-colors hover:text-sky-300 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35'
      title={value}
      onClick={() => onOpenFull(target.id)}
    >
      <PlanIdBadge className='text-[0.68em]' node={target} variant='text' />
      <span className='min-w-0 break-words'>{target.shortTitle}</span>
    </button>
  ) : (
    <span className='min-w-0 break-words'>{value || 'None'}</span>
  );
};
