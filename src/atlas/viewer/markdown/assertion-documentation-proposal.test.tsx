import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { atlasProposalReviewEvent } from '../agent-work-events';
import { AssertionDocumentationProposal } from './assertion-documentation-proposal';

const fixtures = vi.hoisted(() => ({
  executeAsync: vi.fn(async () => ({ ok: true })),
  useDurableOperation: vi.fn(),
}));

vi.mock('@ontahi/react/graph', () => ({
  useDurableOperation: fixtures.useDurableOperation,
}));

it('uses the saved decision, rationale and evidence and opens the exact resulting proposal', async () => {
  fixtures.useDurableOperation.mockReturnValue({ executeAsync: fixtures.executeAsync });
  const props = {
    assertion: {
      statement: 'ObjectMirror traverses allFields.',
      question: 'Does the language guarantee the order?',
      evidence: 'https://example.org/wollok/mirror',
    },
    decision: {
      outcome: 'implementation-choice' as const,
      rationale: 'Reflection order is implementation-defined.',
      decidedBy: 'Reviewer',
      decidedAt: '2026-12-24T00:00:00.000Z',
    },
    itemId: 'linearization',
    workspaceId: 'wollok',
  };
  const { rerender } = render(<AssertionDocumentationProposal {...props} />);
  await userEvent.click(screen.getByRole('button', { name: 'Propose documentation update' }));
  expect(fixtures.executeAsync).toHaveBeenCalledWith(expect.objectContaining({
    itemId: 'linearization',
    instruction: expect.stringContaining(JSON.stringify({
      outcome: props.decision.outcome,
      rationale: props.decision.rationale,
      ...props.assertion,
    })),
  }));

  const listener = vi.fn();
  globalThis.addEventListener(atlasProposalReviewEvent, listener);
  try {
    fixtures.useDurableOperation.mockReturnValue({
      executeAsync: fixtures.executeAsync,
      isCompleted: true,
      finalValue: { proposalId: 'documentation-proposal' },
    });
    rerender(<AssertionDocumentationProposal {...props} />);
    await waitFor(() => expect(listener).toHaveBeenCalledWith(expect.objectContaining({
      detail: { itemId: 'linearization', workspaceId: 'wollok', proposalId: 'documentation-proposal' },
    })));
  } finally {
    globalThis.removeEventListener(atlasProposalReviewEvent, listener);
  }
});
