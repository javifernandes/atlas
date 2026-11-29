import { type ReactNode } from 'react';
import type {
  PlanStatusGroup,
  PlanWorkstreamNode,
} from '@/atlas/model/snapshot';
import { cn } from '@/lib/classes';

export type Viewport = {
  x: number;
  y: number;
  scale: number;
};

export const statusDotClassName = (statusGroup: PlanStatusGroup) => {
  switch (statusGroup) {
    case 'current':
      return 'bg-emerald-500';
    case 'next':
      return 'bg-sky-500';
    case 'research':
      return 'bg-violet-500';
    case 'backlog':
      return 'bg-amber-500';
    case 'done':
      return 'bg-zinc-300';
    case 'unmaterialized':
      return 'bg-zinc-400';
  }
};

export const getNodeStatusLabel = (node: PlanWorkstreamNode) =>
  node.kind === 'plan' ? node.statusGroup : node.status;

export const normalizeSearchValue = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const IconButton = ({
  active,
  bare,
  children,
  label,
  onClick,
}: {
  active?: boolean;
  bare?: boolean;
  children: ReactNode;
  label: string;
  onClick: () => void;
}) => (
  <button
    type='button'
    aria-label={label}
    aria-pressed={active}
    title={label}
    className={cn(
      'inline-flex size-9 items-center justify-center rounded-md border border-border/70 bg-background/75 text-muted-foreground shadow-sm backdrop-blur-xl transition-colors hover:text-foreground',
      bare && 'border-transparent bg-transparent shadow-none backdrop-blur-none hover:bg-muted/50',
      active && 'border-primary/55 bg-primary/10 text-foreground',
    )}
    onClick={onClick}
  >
    {children}
  </button>
);
