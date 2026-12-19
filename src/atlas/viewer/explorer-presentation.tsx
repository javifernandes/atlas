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
  disabled,
  label,
  onClick,
}: {
  active?: boolean;
  bare?: boolean;
  children: ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) => (
  <button
    type='button'
    aria-label={label}
    aria-pressed={active}
    disabled={disabled}
    title={label}
    className={cn(
      'inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors',
      bare
        ? disabled
          ? 'cursor-default opacity-30'
          : 'hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted/50 focus-visible:text-foreground focus-visible:outline-none'
        : 'border border-border/70 bg-background/75 shadow-sm backdrop-blur-xl',
      !bare && disabled && 'cursor-default opacity-30',
      !bare && !disabled && 'hover:text-foreground',
      active && 'border-primary/55 bg-primary/10 text-foreground',
    )}
    onClick={onClick}
  >
    {children}
  </button>
);
