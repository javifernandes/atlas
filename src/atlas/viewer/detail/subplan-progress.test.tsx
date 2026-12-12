import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { PlanWorkstreamNode } from '../../model/snapshot';
import { SubplanProgress } from './subplan-progress';

it('counts roadmap roots without counting same-plan section links as subplans', () => {
  const plan = (id: string, statusGroup: PlanWorkstreamNode['statusGroup']): PlanWorkstreamNode => ({
    id, statusGroup, status: statusGroup, kind: 'plan', title: id, shortTitle: id,
    territory: 'Atlas', sections: [], relatedCount: 0, candidateCount: 0,
    sourceFilePath: `plans/${id}.md`,
  });
  const root = plan('root', 'current');
  const a = plan('a', 'done');
  const b = plan('b', 'current');
  render(
    <SubplanProgress
      body={'## Research tree\n- [A](a.md)\n  - [Proof](a.md#proof)\n\n- [B](b.md)'}
      context={{
        sourceNode: root,
        nodesById: new Map([[a.id, a], [b.id, b]]),
        nodesByPath: new Map([['plans/a.md', a], ['plans/b.md', b]]),
        nodesBySemanticId: new Map(),
        onOpenFull: vi.fn(),
      }}
      edges={[{ id: 'root-a', from: root.id, to: a.id, kind: 'contains' }]}
    />,
  );
  const progress = screen.getByRole('progressbar');
  expect(progress).toHaveAttribute('aria-valuetext', '1 of 2 subplans done · 1 in progress');
  expect(progress.children).toHaveLength(2);
});
