import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ItemChangeProposalControl } from './plan-agent-control';

const useDurableOperation = vi.hoisted(() => vi.fn());
const useGraphQuery = vi.hoisted(() => vi.fn(() => ({ data: [] })));

vi.mock('@ontahi/react/graph', () => ({ useDurableOperation, useGraphQuery }));

const idleRun = () => ({
  executeAsync: vi.fn(async () => ({
    ok: true,
    kind: 'success',
    value: { taskId: 'atlas.workspace.propose-item-change', runId: 'run-1' },
  })),
  finalValue: undefined,
  isCancelled: false,
  isCompleted: false,
  isFailed: false,
  isPending: false,
  isQueued: false,
  isRunning: false,
  isWaiting: false,
  runError: undefined,
});

describe('ItemChangeProposalControl', () => {
  beforeEach(() => {
    useDurableOperation.mockReset();
    useGraphQuery.mockReturnValue({ data: [] });
  });

  it('starts a durable change proposal with an optional selection', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const user = userEvent.setup();
    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    await user.click(screen.getByRole('button', { name: 'Propose change' }));
    await user.type(screen.getByRole('textbox', { name: 'Selected text' }), 'Current wording');
    const instruction = screen.getByRole('textbox', { name: 'Change instruction' });
    await user.clear(instruction);
    await user.type(instruction, 'Explain the durability boundary.');
    await user.click(screen.getByRole('button', { name: 'Generate proposal' }));

    expect(run.executeAsync).toHaveBeenCalledWith({
      workspace: expect.objectContaining({ locator: { id: 'workspace-1' } }),
      itemId: 'atlas-model/agent-run',
      instruction: 'Explain the durability boundary.',
      selection: 'Current wording',
    });
  });

  it('shows live terminal status and the normalized result', async () => {
    useDurableOperation.mockReturnValue({
      ...idleRun(),
      finalValue: { baseContent: 'Before', summary: 'Clarified wording.', proposedContent: 'After' },
      isCompleted: true,
    });

    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    expect(screen.getByRole('button', { name: 'Review proposal' })).toBeInTheDocument();
    expect(screen.getByText('Clarified wording.')).toBeInTheDocument();
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
  });

  it('keeps progress reachable after the task editor closes', async () => {
    useDurableOperation.mockReturnValue({
      ...idleRun(),
      isRunning: true,
    });

    render(<ItemChangeProposalControl itemId='atlas-model/agent-run' workspaceId='workspace-1' />);

    const trigger = screen.getByRole('button', { name: 'Agent working' });
    await userEvent.click(trigger);
    expect(screen.getByRole('status')).toHaveTextContent('Working');
    await userEvent.click(screen.getByRole('button', { name: 'Close agent task' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(trigger).toBeInTheDocument();
  });
});
