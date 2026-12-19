import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlanAgentControl } from './plan-agent-control';

const useDurableOperation = vi.hoisted(() => vi.fn());

vi.mock('@ontahi/react/graph', () => ({ useDurableOperation }));

const idleRun = () => ({
  executeAsync: vi.fn(async () => ({
    ok: true,
    kind: 'success',
    value: { taskId: 'atlas.workspace.start-plan-agent', runId: 'run-1' },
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

describe('PlanAgentControl', () => {
  beforeEach(() => useDurableOperation.mockReset());

  it('starts a durable Agent Run with the selected Plan and bounded task', async () => {
    const run = idleRun();
    useDurableOperation.mockReturnValue(run);
    const user = userEvent.setup();
    render(<PlanAgentControl planId='plan:atlas://plans/166-runtime' workspaceId='workspace-1' />);

    await user.click(screen.getByRole('button', { name: 'Implement with agent' }));
    const task = screen.getByRole('textbox', { name: 'Agent task' });
    await user.clear(task);
    await user.type(task, 'Implement the durable launch slice.');
    await user.click(screen.getByRole('button', { name: 'Start Agent Run' }));

    expect(run.executeAsync).toHaveBeenCalledWith({
      workspace: expect.objectContaining({ locator: { id: 'workspace-1' } }),
      planId: 'plan:atlas://plans/166-runtime',
      task: 'Implement the durable launch slice.',
    });
  });

  it('shows live terminal status and the normalized result', async () => {
    useDurableOperation.mockReturnValue({
      ...idleRun(),
      finalValue: { output: 'Implementation complete.' },
      isCompleted: true,
    });

    render(<PlanAgentControl planId='plan:atlas://plans/166-runtime' workspaceId='workspace-1' />);

    expect(screen.getByText('Completed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Implement with agent' }));
    expect(screen.getByText('Implementation complete.')).toBeInTheDocument();
  });
});
