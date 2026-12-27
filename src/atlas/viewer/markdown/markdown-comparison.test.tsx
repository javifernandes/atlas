import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { renderMarkdownBody } from './render-markdown';

it('highlights an inserted rich paragraph and keeps its neighbors unchanged', () => {
  const before = '## Reflection\n\nExisting observation.\n\n## Invariants\n\nExisting rule.';
  const after = before.replace('## Invariants', 'Reflection uses **effective field order**.\n\n## Invariants');
  const context = {
    nodesById: new Map(),
    nodesByPath: new Map(),
    nodesBySemanticId: new Map(),
    onOpenFull: () => {},
    sourceNode: { id: 'linearization', kind: 'operation' } as PlanWorkstreamNode,
  };

  render(<>{renderMarkdownBody(after, context, { otherBody: before, side: 'added' })}</>);

  expect(screen.getByText('effective field order', { selector: 'strong' }).closest('[data-review-change]'))
    .toHaveAttribute('data-review-change', 'added');
  expect(screen.getByRole('heading', { name: 'Invariants' }).closest('[data-review-change]')).toBeNull();
  expect(screen.getByText('Existing observation.').closest('[data-review-change]')).toBeNull();
});
