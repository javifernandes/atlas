import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AgentWorkControl } from './agent-work-control';
import { reportAtlasLocalAgentRun } from './agent-work-events';

const useGraphQuery = vi.hoisted(() => vi.fn());
vi.mock('@ontahi/react/graph', () => ({ useGraphQuery }));

const queryResult = (data: unknown[]) => ({
  data,
  isLoading: false,
  refetch: vi.fn(async () => ({ data })),
});

describe('AgentWorkControl', () => {
  beforeEach(() => useGraphQuery.mockReset());

  it('shows active documentation work only for the current workspace', async () => {
    useGraphQuery.mockReturnValue(queryResult([]));
    render(<AgentWorkControl onOpenItem={vi.fn()} resolveItemLabel={() => 'Linearization'} workspaceId='wollok' />);
    const run = { id: 'active', workspaceId: 'wollok', itemId: 'linearization', label: 'Preparing documentation proposal…' };
    act(() => {
      reportAtlasLocalAgentRun({ ...run, workspaceId: 'other' }, true);
      reportAtlasLocalAgentRun(run, true);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Agent activity, 1 working' }));
    expect(screen.getByRole('region', { name: 'In progress' })).toHaveTextContent(run.label);
    act(() => reportAtlasLocalAgentRun(run, false));
    expect(screen.queryByRole('region', { name: 'In progress' })).not.toBeInTheDocument();
  });

  it('aggregates reviewable work and opens its Item', async () => {
    useGraphQuery.mockImplementation((_query, options?: { queryKey: string[] }) =>
      queryResult(options?.queryKey[0] === 'AtlasItemChangeProposal' ? [{
        id: 'proposal-1',
        itemId: 'atlas:item-a',
        summary: 'Clarify the delivery boundary.',
        createdAt: new Date().toISOString(),
      }] : []));
    const openItem = vi.fn();
    const user = userEvent.setup();
    render(
      <AgentWorkControl
        onOpenItem={openItem}
        resolveItemLabel={() => 'Item A'}
        workspaceId='workspace-1'
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Agent activity, 1 needing attention' });
    expect(trigger).toHaveTextContent('1');
    await user.click(trigger);
    expect(screen.getByText('Ready to review · 1')).toBeInTheDocument();
    expect(screen.getByText('Clarify the delivery boundary.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Item A/ }));
    expect(openItem).toHaveBeenCalledWith('atlas:item-a');
  });

  it('keeps recent external delivery outcomes reachable without marking them as attention', async () => {
    useGraphQuery.mockImplementation((_query, options?: { queryKey: string[] }) =>
      queryResult(options?.queryKey[0] === 'AtlasChangeDelivery' ? [{
        id: 'delivery-1',
        itemId: 'atlas:item-a',
        provider: 'github',
        mode: 'pull-request',
        status: 'published',
        externalKind: 'pull-request',
        externalUrl: 'https://github.com/example/repo/pull/1',
        updatedAt: new Date().toISOString(),
      }] : []));
    const user = userEvent.setup();
    render(
      <AgentWorkControl
        onOpenItem={vi.fn()}
        resolveItemLabel={() => 'Item A'}
        workspaceId='workspace-1'
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Agent activity' }));
    expect(screen.getByText('Recent outcomes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open external delivery' })).toHaveAttribute(
      'href',
      'https://github.com/example/repo/pull/1',
    );
  });

  it('keeps published outbound changes visible when no delivery was reconstructed', async () => {
    useGraphQuery.mockImplementation((_query, options?: { queryKey: string[] }) =>
      queryResult(options?.queryKey[0] === 'AtlasOutboundChange' ? [{
        id: 'change-1',
        itemId: 'atlas:item-a',
        repository: 'example/repo',
        sourcePath: 'atlas/items/item-a.md',
        status: 'published',
        pullRequestUrl: 'https://github.com/example/repo/pull/1',
        updatedAt: new Date().toISOString(),
      }] : []));
    const user = userEvent.setup();
    render(
      <AgentWorkControl
        onOpenItem={vi.fn()}
        resolveItemLabel={() => 'Item A'}
        workspaceId='workspace-1'
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Agent activity' }));
    expect(screen.getByText('example/repo pull request · published')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open external delivery' })).toHaveAttribute(
      'href',
      'https://github.com/example/repo/pull/1',
    );
  });
});
