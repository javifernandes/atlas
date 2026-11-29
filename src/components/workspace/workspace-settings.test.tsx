import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';

const useGraphQueryMock = vi.hoisted(() => vi.fn());
const useOperationMock = vi.hoisted(() => vi.fn());
const useDurableOperationMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const refreshMock = vi.hoisted(() => vi.fn());

vi.mock('@ontahi/react/graph', () => ({
  useDurableOperation: useDurableOperationMock,
  useGraphQuery: useGraphQueryMock,
  useOperation: useOperationMock,
  useRuntimeTransportCapability: () => undefined,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}));

import { WorkspaceSettings } from './workspace-settings';

const viewer = {
  email: 'owner@example.com',
  id: 'user-1',
  image: null,
  name: 'Owner',
};

const queryResult = (overrides: Record<string, unknown> = {}) => ({
  data: undefined,
  isError: false,
  isLoading: false,
  refetch: vi.fn(),
  ...overrides,
});

describe('WorkspaceSettings', () => {
  beforeEach(() => {
    useGraphQueryMock.mockReset();
    useGraphQueryMock.mockReturnValue(queryResult({ data: [] }));
    useOperationMock.mockReset();
    useDurableOperationMock.mockReset();
    pushMock.mockReset();
    refreshMock.mockReset();
    useOperationMock.mockReturnValue({
      executeAsync: vi.fn().mockResolvedValue({
        ok: true,
        value: {
          connectionRequired: false,
          id: 'workspace-1',
          repositories: [],
          visibility: 'public',
        },
      }),
      isExecuting: false,
    });
    useDurableOperationMock.mockReturnValue({
      executeAsync: vi.fn(), isExecuting: false, isQueued: false, isRunning: false,
      runError: undefined,
    });
  });

  it('renders a loading state while the authorized Graph Query is pending', () => {
    useGraphQueryMock.mockReturnValue(queryResult({ isLoading: true }));

    render(<WorkspaceSettings viewer={viewer} />);

    expect(screen.getByLabelText('Loading workspace settings')).toBeInTheDocument();
  });

  it('offers to retry a failed Graph Query', () => {
    const workspaceRefetch = vi.fn();
    const membersRefetch = vi.fn();
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({ isError: true, refetch: workspaceRefetch }))
      .mockReturnValueOnce(queryResult({ refetch: membersRefetch }))
      .mockReturnValueOnce(queryResult())
      .mockReturnValueOnce(queryResult());

    render(<WorkspaceSettings viewer={viewer} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('heading', { name: 'Settings unavailable' })).toBeInTheDocument();
    expect(workspaceRefetch).toHaveBeenCalledOnce();
    expect(membersRefetch).toHaveBeenCalledOnce();
  });

  it('renders the denied state when authority exposes no Workspace', () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(<WorkspaceSettings viewer={viewer} />);

    expect(screen.getByRole('heading', { name: 'No active membership' })).toBeInTheDocument();
  });

  it('explains why no contributors are available to invite', () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Acme', slug: 'acme', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({ data: [{
        id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
      }] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(<WorkspaceSettings activeSection='people' viewer={viewer} />);

    expect(screen.getByText('No contributors available to invite')).toBeInTheDocument();
    expect(
      screen.getByText(/Connect a repository with other contributors to discover more people/),
    ).toBeInTheDocument();
  });

  it('uses server-resolved owner authority for Source administration', async () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Acme', slug: 'acme', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({
        data: [{
          id: 'membership-1', role: 'owner', status: 'active', user: null, userId: viewer.id,
        }],
      }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(
      <WorkspaceSettings activeSection='sources' viewer={viewer} workspaceRole='owner' />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add repository' }));
    expect(await screen.findByPlaceholderText('Search your repositories…')).toBeEnabled();
    expect(screen.queryByText('Only a Workspace owner can connect repositories.')).not.toBeInTheDocument();
  });

  it('requires the exact repository before removing a Source and reconciling the Workspace', async () => {
    const sourcesRefetch = vi.fn().mockResolvedValue(undefined);
    const importsRefetch = vi.fn().mockResolvedValue(undefined);
    const removeAsync = vi.fn().mockResolvedValue({
      ok: true,
      value: { id: 'source-1', repository: 'acme/product', status: 'paused' },
    });
    const reconcileAsync = vi.fn().mockResolvedValue({
      ok: true,
      value: { runId: 'run-1', status: 'queued' },
    });
    useOperationMock.mockReturnValue({ executeAsync: removeAsync, isExecuting: false });
    useDurableOperationMock.mockReturnValue({
      executeAsync: reconcileAsync,
      isExecuting: false,
      isQueued: false,
      isRunning: false,
      runError: undefined,
    });
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Acme', slug: 'acme', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({ data: [{
        id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
      }] }))
      .mockReturnValueOnce(queryResult({
        data: [{
          contributorAccess: 'approval-required',
          id: 'source-1',
          provider: 'github',
          ref: 'main',
          repository: 'acme/product',
          sourceId: 'product',
          status: 'active',
        }],
        refetch: sourcesRefetch,
      }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [], refetch: importsRefetch }));

    render(
      <WorkspaceSettings activeSection='sources' viewer={viewer} workspaceRole='owner' />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove source' }));
    const confirmButton = screen.getByRole('button', { name: 'Remove Source' });
    expect(confirmButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Type.*acme\/product.*to confirm/), {
      target: { value: 'acme/product' },
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(removeAsync).toHaveBeenCalledWith({
        workspace: atlasWorkspaceRef('workspace-1'),
        source: { id: 'source-1' },
        confirmationRepository: 'acme/product',
      });
      expect(reconcileAsync).toHaveBeenCalledWith({
        workspace: atlasWorkspaceRef('workspace-1'),
        triggerSourceId: null,
        trigger: 'source-removal',
      });
      expect(sourcesRefetch).toHaveBeenCalledOnce();
      expect(importsRefetch).toHaveBeenCalledOnce();
    });
  });

  it('renders a settings sidebar and only the selected section', () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Atlas', slug: 'atlas', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({ data: [{
        id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
      }] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(<WorkspaceSettings viewer={viewer} />);

    expect(screen.getByRole('link', { name: /General/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: /Sources/ })).toHaveAttribute(
      'href',
      '/w/atlas/settings?section=sources',
    );
    expect(screen.getByRole('heading', { name: 'Visibility' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Danger Zone' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sources' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Members' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Danger Zone/ })).not.toBeInTheDocument();
  });

  it('updates visibility from the General section', async () => {
    const workspaceRefetch = vi.fn().mockResolvedValue(undefined);
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Atlas', slug: 'atlas', visibility: 'private' }],
        refetch: workspaceRefetch,
      }))
      .mockReturnValueOnce(queryResult({ data: [{
        id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
      }] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(<WorkspaceSettings viewer={viewer} />);

    fireEvent.click(screen.getByRole('button', { name: 'Workspace access' }));
    fireEvent.click(screen.getByRole('option', { name: /Public/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save visibility' }));

    await waitFor(() => {
      expect(useOperationMock.mock.results[0]?.value.executeAsync).toHaveBeenCalledWith({
        workspace: atlasWorkspaceRef('workspace-1'),
        visibility: 'public',
      });
      expect(workspaceRefetch).toHaveBeenCalledOnce();
    });
  });

  it('renders only memberships returned by the authorized Graph Query', () => {
    useGraphQueryMock
      .mockReturnValueOnce(
        queryResult({
          data: [
            {
              id: 'workspace-1',
              name: 'Atlas',
              slug: 'atlas',
              visibility: 'private',
            },
          ],
        }),
      )
      .mockReturnValueOnce(
        queryResult({
          data: [
            {
              id: 'membership-2',
              role: 'viewer',
              status: 'active',
              user: { email: 'reader@example.com', id: 'user-2', image: null, name: 'Reader' },
              userId: 'user-2',
            },
            {
              id: 'membership-1',
              role: 'owner',
              status: 'active',
              user: viewer,
              userId: viewer.id,
            },
          ],
        }),
      )
      .mockReturnValueOnce(
        queryResult({
          data: [
            {
              contributorAccess: 'approval-required',
              id: 'source-1',
              provider: 'github',
              ref: 'main',
              repository: 'javifernandes/atlas',
              sourceId: 'atlas',
              status: 'active',
            },
          ],
        }),
      )
      .mockReturnValueOnce(
        queryResult({
          data: [
            {
              avatarUrl: 'https://avatars.example/javi.png',
              contributionCount: 3,
              id: 'contributor-1',
              kind: 'person',
              lastContributedAt: '2026-11-01T00:00:00.000Z',
              linkedUserId: null,
              login: 'javi',
              provider: 'github',
              providerAccountId: '42',
              sourceId: 'atlas',
            },
            {
              avatarUrl: 'https://avatars.example/javifernandes.png',
              contributionCount: 42,
              id: 'contributor-linked-atlas',
              kind: 'person',
              lastContributedAt: '2026-11-01T00:00:00.000Z',
              linkedUserId: viewer.id,
              login: 'javifernandes',
              provider: 'github',
              providerAccountId: '84',
              sourceId: 'atlas',
            },
            {
              avatarUrl: 'https://avatars.example/javifernandes.png',
              contributionCount: 110,
              id: 'contributor-linked-ontahi',
              kind: 'person',
              lastContributedAt: '2026-10-31T00:00:00.000Z',
              linkedUserId: viewer.id,
              login: 'javifernandes',
              provider: 'github',
              providerAccountId: '84',
              sourceId: 'ontahi',
            },
            {
              avatarUrl: 'https://avatars.example/javifernandes.png',
              contributionCount: 3,
              id: 'contributor-linked-bookops',
              kind: 'person',
              lastContributedAt: '2026-09-19T00:00:00.000Z',
              linkedUserId: viewer.id,
              login: 'javifernandes',
              provider: 'github',
              providerAccountId: '84',
              sourceId: 'bookops',
            },
            {
              avatarUrl: null,
              contributionCount: 2,
              id: 'contributor-linked-without-membership',
              kind: 'person',
              lastContributedAt: '2026-10-20T00:00:00.000Z',
              linkedUserId: 'user-3',
              login: 'atlas-friend',
              provider: 'github',
              providerAccountId: '126',
              sourceId: 'atlas',
            },
          ],
        }),
      );

    render(<WorkspaceSettings activeSection='people' viewer={viewer} />);

    expect(screen.getByRole('heading', { name: 'Atlas' })).toBeInTheDocument();
    expect(screen.getByText('/atlas · private')).toBeInTheDocument();
    expect(screen.getByText('owner@example.com')).toBeInTheDocument();
    expect(screen.getByText('reader@example.com')).toBeInTheDocument();
    expect(screen.getAllByText(/@javifernandes/)).toHaveLength(1);
    expect(
      screen.getByText(/155 merged PRs across atlas, bookops, ontahi/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@javifernandes' })).toHaveAttribute(
      'href',
      'https://github.com/javifernandes',
    );
    expect(screen.getByText('@javi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@javi' })).toHaveAttribute(
      'href',
      'https://github.com/javi',
    );
    expect(screen.getByText(/3 merged PRs across atlas/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Invite' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Role for @javi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@atlas-friend' })).toBeInTheDocument();

  });

  it('renders repository import history with revision, duration, and failure details', () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Acme', slug: 'acme', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({ data: [{
        id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
      }] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [{
        completedAt: '2026-11-05T12:00:02.000Z',
        diagnosticsJson: '{}',
        error: 'GitHub tree unavailable',
        id: 'import-1',
        observedRevision: 'abc123',
        providerDeliveryId: null,
        pullRequestNumber: null,
        pullRequestTitle: null,
        pullRequestAuthorAvatarUrl: null,
        repository: 'acme/product',
        startedAt: '2026-11-05T12:00:00.000Z',
        status: 'failed',
        trigger: 'connection',
        triggerRevision: null,
        triggerSourceId: 'source-1',
      }, {
        id: 'import-2',
        repository: 'acme/product',
        trigger: 'pull-request',
        pullRequestNumber: 42,
        pullRequestTitle: 'Improve workspace history',
        pullRequestAuthorAvatarUrl: 'https://avatars.githubusercontent.com/u/101',
        startedAt: '2026-11-05T12:01:00.000Z',
        completedAt: '2026-11-05T12:01:02.000Z',
        status: 'completed',
      }, {
        id: 'import-3',
        repository: 'acme/legacy',
        trigger: 'pull-request',
        pullRequestNumber: 43,
        pullRequestTitle: null,
        pullRequestAuthorAvatarUrl: null,
        startedAt: '2026-11-05T12:02:00.000Z',
        completedAt: '2026-11-05T12:02:02.000Z',
        status: 'completed',
      }, ...Array.from({ length: 8 }, (_, index) => ({
        id: `older-import-${index}`,
        repository: 'acme/legacy',
        trigger: 'pull-request',
        pullRequestNumber: 100 + index,
        pullRequestTitle: null,
        pullRequestAuthorAvatarUrl: null,
        startedAt: '2026-11-04T12:00:00.000Z',
        completedAt: '2026-11-04T12:00:02.000Z',
        status: 'completed',
      }))] }));

    render(
      <WorkspaceSettings activeSection='history' viewer={viewer} workspaceRole='owner' />,
    );

    expect(screen.getByRole('heading', { name: 'Import history' })).toBeInTheDocument();
    expect(screen.getAllByText('acme/product', { selector: 'span' })).toHaveLength(2);
    const pullRequest = screen.getByRole('link', { name: 'Improve workspace history' });
    expect(pullRequest).toHaveAttribute('href', 'https://github.com/acme/product/pull/42');
    expect(pullRequest.querySelector('img')).toHaveAttribute('src', 'https://avatars.githubusercontent.com/u/101');
    const fallback = screen.getByRole('link', { name: 'PR #43' });
    expect(fallback).toHaveAttribute('href', 'https://github.com/acme/legacy/pull/43');
    expect(fallback.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: /abc123/ })).toHaveAttribute(
      'href',
      'https://github.com/acme/product/tree/abc123',
    );
    expect(screen.getByText('GitHub tree unavailable')).toBeInTheDocument();
    expect(screen.getByText('failed')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Daily import counts' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'PR #107' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Older' }));
    expect(screen.getByRole('link', { name: 'PR #107' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Older' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by repository' }), {
      target: { value: 'acme/product' },
    });
    expect(screen.getByRole('link', { name: 'Improve workspace history' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'PR #107' })).not.toBeInTheDocument();
  });

  it('requires the exact slug before deleting an owner Workspace', async () => {
    useGraphQueryMock
      .mockReturnValueOnce(queryResult({
        data: [{ id: 'workspace-1', name: 'Acme', slug: 'acme', visibility: 'private' }],
      }))
      .mockReturnValueOnce(queryResult({
        data: [{
          id: 'membership-1', role: 'owner', status: 'active', user: viewer, userId: viewer.id,
        }],
      }))
      .mockReturnValueOnce(queryResult({ data: [] }))
      .mockReturnValueOnce(queryResult({ data: [] }));

    render(
      <WorkspaceSettings viewer={viewer} workspaceRole='owner' />,
    );

    const deleteButton = screen.getByRole('button', { name: 'Delete Workspace' });
    expect(deleteButton).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(deleteButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const confirmButton = screen.getAllByRole('button', { name: 'Delete Workspace' }).at(-1)!;
    expect(confirmButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Type.*acme.*to confirm/), {
      target: { value: 'acme' },
    });
    expect(confirmButton).toBeEnabled();
    fireEvent.click(confirmButton);

    const deleteOperation = useOperationMock.mock.results.at(-1)?.value;
    await waitFor(() => {
      expect(deleteOperation.executeAsync).toHaveBeenCalledWith({
        workspace: atlasWorkspaceRef('workspace-1'),
        confirmationSlug: 'acme',
      });
      expect(pushMock).toHaveBeenCalledWith('/');
      expect(refreshMock).toHaveBeenCalledOnce();
    });
  });
});
