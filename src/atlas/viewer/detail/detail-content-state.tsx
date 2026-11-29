import { Info } from 'lucide-react';
import { AtlasMark } from '@/components/atlas-mark';
import { AuthControl } from '@/components/auth/auth-control';
import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { PlanTitle } from '@/atlas/viewer/plan-title';

export type NodeContentState =
  | { status: 'loading' }
  | { status: 'loaded'; markdown: string }
  | { status: 'session-expired' }
  | { status: 'error' };

export const DetailContentLoading = ({ node }: { node: PlanWorkstreamNode }) => (
  <div
    role='status'
    aria-label={`Loading ${node.shortTitle}`}
    aria-live='polite'
    className='grid min-h-[min(48vh,420px)] place-items-center'
  >
    <div className='flex flex-col items-center gap-3 text-center'>
      <div className='relative grid size-16 place-items-center'>
        <span className='absolute inset-3 rounded-full bg-sky-300/8 blur-xl motion-safe:animate-pulse motion-reduce:animate-none' />
        <AtlasMark
          className='size-9 opacity-75 motion-safe:animate-[pulse_2.8s_ease-in-out_infinite] motion-reduce:animate-none'
          priority
        />
      </div>
      <div className='grid gap-1.5'>
        <span className='font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground/65'>
          Loading source
        </span>
        <PlanTitle
          className='justify-center text-sm font-medium text-muted-foreground'
          node={node}
          titleClassName='line-clamp-1'
        />
      </div>
    </div>
  </div>
);

export const DetailContentError = ({
  node,
  sessionExpired,
}: {
  node: PlanWorkstreamNode;
  sessionExpired: boolean;
}) => (
  <div
    role='alert'
    aria-label={`Could not load ${node.shortTitle}`}
    className='grid min-h-[min(48vh,420px)] place-items-center'
  >
    <div className='flex max-w-sm flex-col items-center gap-3 px-6 text-center'>
      <span className='grid size-10 place-items-center rounded-full bg-muted/55 text-muted-foreground'>
        <Info aria-hidden='true' className='size-4' />
      </span>
      <div className='grid gap-1.5'>
        <span className='text-sm font-medium text-foreground/85'>
          {sessionExpired ? 'Your session has expired' : 'Source content is unavailable'}
        </span>
        <span className='text-xs leading-5 text-muted-foreground'>
          {sessionExpired
            ? 'Sign in again to reopen this item.'
            : 'Atlas couldn’t read this item’s source right now.'}
        </span>
        <PlanTitle
          className='mt-1 justify-center text-xs text-muted-foreground/75'
          node={node}
          titleClassName='line-clamp-1'
        />
      </div>
      {sessionExpired ? (
        <AuthControl authAvailable callbackURL={globalThis.location.href} viewer={null} />
      ) : null}
    </div>
  </div>
);
