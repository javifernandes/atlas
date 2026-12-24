import { buildPlanWorkstreamSnapshotFromFiles } from '../markdown/build-snapshot';
import type { AtlasExecutionStreamProjection } from '../model/execution-stream';
import type { PlanWorkstreamSnapshot } from '../model/snapshot';
import { withAtlasPostgresQueryContext } from '../persistence/postgres-observability';
import { getAtlasServerApplication, resolveAtlasStorageMode } from './atlas-composition';

export type AtlasPageData = {
  workspaceProjectionRevisionId?: string | null;
  executionStreams: AtlasExecutionStreamProjection[];
  snapshot: PlanWorkstreamSnapshot;
};

const emptyPageData = (): AtlasPageData => ({
  executionStreams: [],
  snapshot: { ...buildPlanWorkstreamSnapshotFromFiles([]), evidence: [] },
});

const omitNodeMarkdown = ({
  markdown: _markdown,
  ...node
}: PlanWorkstreamSnapshot['nodes'][number]) => node;

const scopeExecutionStreamsToSnapshot = (
  executionStreams: AtlasExecutionStreamProjection[],
  snapshot: PlanWorkstreamSnapshot,
): AtlasExecutionStreamProjection[] => {
  const visiblePlanIds = new Set(snapshot.nodes.map(node => node.id));
  const visibleRepositories = new Set([
    ...snapshot.nodes.flatMap(node =>
      node.sourceRepository ? [node.sourceRepository.toLocaleLowerCase()] : [],
    ),
    ...(snapshot.documents ?? []).flatMap(node =>
      node.sourceRepository ? [node.sourceRepository.toLocaleLowerCase()] : [],
    ),
  ]);

  const scoped = executionStreams.flatMap(stream => {
    const roots = stream.roots.filter(plan => visiblePlanIds.has(plan.id));
    const currentFocusPlan =
      stream.currentFocusPlan && visiblePlanIds.has(stream.currentFocusPlan.id)
        ? stream.currentFocusPlan
        : null;
    const activities = stream.activities.flatMap(activity => {
      const plan = activity.plan && visiblePlanIds.has(activity.plan.id) ? activity.plan : null;
      const pullRequest = activity.pullRequest;
      if (pullRequest && !visibleRepositories.has(pullRequest.repositoryFullName.toLowerCase())) {
        return [];
      }
      return plan || pullRequest ? [{ ...activity, plan }] : [];
    });

    return roots.length > 0 || currentFocusPlan || activities.length > 0
      ? [{ ...stream, activities, currentFocusPlan, roots }]
      : [];
  });
  const visibleStreamIds = new Set(scoped.map(stream => stream.id));

  return scoped.map(stream => ({
    ...stream,
    forkedFromStream:
      stream.forkedFromStream && visibleStreamIds.has(stream.forkedFromStream.id)
        ? stream.forkedFromStream
        : null,
  }));
};

export const createAtlasPageSnapshot = (
  snapshot: PlanWorkstreamSnapshot,
): PlanWorkstreamSnapshot => ({
  ...snapshot,
  nodes: snapshot.nodes.map(omitNodeMarkdown),
  documents: snapshot.documents?.map(omitNodeMarkdown),
});

export const getAtlasPageData = async (
  userId?: string | null,
  selectedStreamId?: string | null,
  workspaceId?: string | null,
  options?: { requireWorkspaceProjection: true },
): Promise<AtlasPageData> =>
  withAtlasPostgresQueryContext(
    {
      operation: 'atlas.page.read',
      trigger: userId ? 'authenticated-page' : 'public-page',
    },
    async () => {
      const atlas = await getAtlasServerApplication();
      if (options?.requireWorkspaceProjection &&
          (!workspaceId || !('getWorkspacePageProjection' in atlas))) {
        return emptyPageData();
      }
      const hasWorkspaceRevision = Boolean(workspaceId && 'getWorkspacePageProjection' in atlas);
      const [pageProjection, executionStreams] = await Promise.all([
        workspaceId && 'getWorkspacePageProjection' in atlas
          ? atlas.getWorkspacePageProjection(workspaceId)
          : (workspaceId && 'getWorkspacePageProjectionSnapshot' in atlas
          ? atlas.getWorkspacePageProjectionSnapshot(workspaceId)
          : workspaceId && 'getWorkspaceProjectionSnapshot' in atlas
            ? atlas.getWorkspaceProjectionSnapshot(workspaceId).then(value =>
                value ? createAtlasPageSnapshot(value) : null,
              )
            : 'getPageProjectionSnapshot' in atlas
              ? atlas.getPageProjectionSnapshot()
              : atlas.getProjectionSnapshot().then(value =>
                  value ? createAtlasPageSnapshot(value) : null,
                )).then(snapshot => snapshot ? { id: null, snapshot } : null),
        userId
          ? selectedStreamId
            ? atlas.getExecutionStreams(userId, { selectedStreamId })
            : atlas.getExecutionStreams(userId)
          : Promise.resolve([]),
      ]);

      const snapshot =
        !options?.requireWorkspaceProjection && workspaceId &&
          resolveAtlasStorageMode() === 'memory' && 'getProjectionSnapshot' in atlas
          ? await atlas.getProjectionSnapshot()
          : pageProjection?.snapshot;

      const visibleExecutionStreams =
        workspaceId
          ? (snapshot ? scopeExecutionStreamsToSnapshot(executionStreams, snapshot) : [])
          : executionStreams;
      const data = snapshot
        ? { executionStreams: visibleExecutionStreams, snapshot }
        : { ...emptyPageData(), executionStreams: visibleExecutionStreams };
      return hasWorkspaceRevision
        ? { ...data, workspaceProjectionRevisionId: pageProjection?.id ?? null }
        : data;
    },
  );
