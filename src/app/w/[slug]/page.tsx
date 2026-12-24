import { headers } from 'next/headers';

import { getAtlasPageData } from '@/atlas/server/get-atlas-page-data';
import { hasAtlasWorkspaceModelProvider } from '@/atlas/server/model-provider';
import {
  getAtlasReadableWorkspaceForUser,
  listAtlasWorkspacesForUser,
} from '@/atlas/workspace/workspace-access';
import {
  listAtlasWorkspaceSources,
  listAtlasWorkspaceSyncRuns,
} from '@/atlas/workspace/workspace-task-runs';
import { getAtlasRequestAccess } from '@/auth/server';
import { AtlasExplorerClient } from '@/components/atlas-explorer-client';
import { AuthControl } from '@/components/auth/auth-control';
import { AuthLanding } from '@/components/auth/auth-landing';
import { PlanAssistant } from '@/components/plan-assistant';
import { WorkspaceAccessDenied } from '@/components/workspace/workspace-access-denied';
import { WorkspaceControl } from '@/components/workspace/workspace-control';
import { WorkspaceEmptyState } from '@/components/workspace/workspace-empty-state';
import { WorkspaceProjectionObserver } from '@/components/workspace/workspace-projection-observer';
import { WorkspaceSyncActivity } from '@/components/workspace/workspace-sync-activity';
import type { PlanWorkstreamSnapshot } from '@/atlas/model/snapshot';

export const dynamic = 'force-dynamic';

type WorkspacePageProps = {
  params: { slug: string };
  searchParams?: { session?: string | string[] };
};

const importingWorkspaceSnapshot = (
  workspace: { id: string; name: string },
  sources: Array<{ id: string; repository: string | null; sourceId: string }>,
): PlanWorkstreamSnapshot => ({
  generatedAt: new Date().toISOString(),
  metrics: [],
  territories: [],
  nodes: [
    {
      candidateCount: 0,
      id: `workspace:${workspace.id}`,
      kind: 'root',
      relatedCount: sources.length,
      sections: [],
      shortTitle: workspace.name,
      status: 'importing',
      statusGroup: 'current',
      territory: workspace.name,
      title: workspace.name,
    },
    ...sources.map(source => ({
      candidateCount: 0,
      id: `workspace-source:${source.id}`,
      kind: 'project' as const,
      relatedCount: 1,
      sections: [],
      shortTitle: source.repository ?? source.sourceId,
      sourceId: source.sourceId,
      status: 'importing',
      statusGroup: 'current' as const,
      territory: workspace.name,
      title: source.repository ?? source.sourceId,
    })),
  ],
  edges: sources.map(source => ({
    from: `workspace:${workspace.id}`,
    id: `workspace:${workspace.id}:contains:${source.id}`,
    kind: 'contains',
    to: `workspace-source:${source.id}`,
  })),
});

const withImportingSources = (
  snapshot: PlanWorkstreamSnapshot,
  workspace: { id: string; name: string },
  sources: Array<{ id: string; repository: string | null; sourceId: string }>,
): PlanWorkstreamSnapshot => {
  const representedSourceIds = new Set(
    snapshot.nodes.flatMap(node => node.sourceId ? [node.sourceId] : []),
  );
  const representedRepositories = new Set(
    snapshot.nodes.flatMap(node =>
      node.sourceRepository ? [node.sourceRepository.toLowerCase()] : [],
    ),
  );
  const missingSources = sources.filter(source =>
    !representedSourceIds.has(source.sourceId) &&
    (!source.repository || !representedRepositories.has(source.repository.toLowerCase())),
  );
  if (missingSources.length === 0) return snapshot;

  const root = snapshot.nodes.find(node => node.kind === 'root');
  if (!root) return snapshot;

  return {
    ...snapshot,
    nodes: [
      ...snapshot.nodes,
      ...missingSources.map(source => ({
        candidateCount: 0,
        id: `workspace-source:${source.id}`,
        kind: 'project' as const,
        relatedCount: 1,
        sections: [],
        shortTitle: source.repository ?? source.sourceId,
        sourceId: source.sourceId,
        sourceRepository: source.repository ?? undefined,
        status: 'importing',
        statusGroup: 'current' as const,
        territory: workspace.name,
        title: source.repository ?? source.sourceId,
      })),
    ],
    edges: [
      ...snapshot.edges,
      ...missingSources.map(source => ({
        from: root.id,
        id: `${root.id}:contains:${source.id}`,
        kind: 'contains' as const,
        to: `workspace-source:${source.id}`,
      })),
    ],
  };
};

const WorkspacePage = async ({ params, searchParams }: WorkspacePageProps) => {
  const access = await getAtlasRequestAccess(headers());
  if (!access.canRead || !access.viewer) {
    return (
      <AuthLanding
        authAvailable={access.authAvailable}
        callbackURL={`/w/${encodeURIComponent(params.slug)}`}
        configurationError={access.configurationError}
        viewer={access.viewer}
      />
    );
  }

  const workspace = await getAtlasReadableWorkspaceForUser(access.viewer.id, params.slug);
  if (!workspace) return <WorkspaceAccessDenied viewer={access.viewer} />;

  if (workspace.role === null) {
    const { snapshot } = await getAtlasPageData(null, null, workspace.id, {
      requireWorkspaceProjection: true,
    });
    return (
      <>
        <AtlasExplorerClient executionStreams={[]} snapshot={snapshot} workspaceSlug={workspace.slug} />
        <AuthControl
          authAvailable={access.authAvailable}
          className='fixed right-4 z-[140]'
          variant='chrome'
          viewer={access.viewer}
        />
      </>
    );
  }

  const memberWorkspace = { ...workspace, role: workspace.role };
  const selectedStreamId = Array.isArray(searchParams?.session)
    ? searchParams.session[0]
    : searchParams?.session;
  const [{ executionStreams, snapshot, workspaceProjectionRevisionId }, syncRuns, sources, workspaces] = await Promise.all([
    getAtlasPageData(access.viewer.id, selectedStreamId, workspace.id),
    listAtlasWorkspaceSyncRuns(workspace.id),
    listAtlasWorkspaceSources(workspace.id),
    listAtlasWorkspacesForUser(access.viewer.id),
  ]);

  const projectionIsEmpty =
    snapshot.nodes.length <= 1 &&
    !snapshot.documents?.length;

  if (projectionIsEmpty && sources.length === 0) {
    return (
      <>
        <WorkspaceEmptyState workspace={memberWorkspace} workspaces={workspaces} />
        <WorkspaceProjectionObserver key={workspace.id} renderedRevisionId={workspaceProjectionRevisionId} />
        <WorkspaceSyncActivity runs={syncRuns} />
      </>
    );
  }

  const latestSync = syncRuns[0];
  const syncIsActive = latestSync
    ? latestSync.status === 'queued' ||
      latestSync.status === 'running' ||
      latestSync.status === 'waiting'
    : false;
  const visibleSnapshot = projectionIsEmpty
    ? importingWorkspaceSnapshot(workspace, sources)
    : syncIsActive
      ? withImportingSources(snapshot, workspace, sources)
      : snapshot;

  return (
    <>
      <AtlasExplorerClient
        executionStreams={executionStreams}
        isAuthenticated
        snapshot={{
          ...visibleSnapshot,
          nodes: visibleSnapshot.nodes.map(node =>
            node.kind === 'root'
              ? { ...node, title: workspace.name, shortTitle: workspace.name }
              : node,
          ),
        }}
        workspaceSlug={workspace.slug}
        workspaceId={workspace.id}
      />
      <AuthControl
        authAvailable={access.authAvailable}
        className='fixed right-4 z-[140]'
        variant='chrome'
        viewer={access.viewer}
      />
      <WorkspaceControl workspace={memberWorkspace} workspaces={workspaces} />
      {await hasAtlasWorkspaceModelProvider(workspace.id) ? (
        <PlanAssistant workspaceId={workspace.id} />
      ) : null}
      <WorkspaceProjectionObserver key={workspace.id} renderedRevisionId={workspaceProjectionRevisionId} />
      <WorkspaceSyncActivity runs={syncRuns} />
    </>
  );
};

export default WorkspacePage;
