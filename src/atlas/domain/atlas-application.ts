import {
  createInMemoryDataGraphStorage,
  type DataGraphDefaultStorage,
} from '@ontahi/core';
import {
  createInMemoryTaskStorage,
  createInProcessTaskRuntime,
  createApplicationRuntimeProtocol,
  ontahi,
  ResourceQuota,
  type TaskConfig,
  type TaskRunListItem,
  type TaskStorage,
} from '@ontahi/core/runtime/server';
import { Effect } from 'effect';

import { parseAtlasSourceRecords } from '../markdown/build-snapshot';
import type { AtlasObservedPullRequest } from '../github/pull-request-evidence';
import type { PlanWorkstreamSnapshot } from '../model/snapshot';
import { retrieveRelevantAssistantDocuments } from '../model/plan-assistant';
import type {
  AtlasExecutionStreamProjection,
} from '../model/execution-stream';
import type { NormalizedAtlasSourceRecord } from '../sources/normalized-source';
import type { AtlasLoadedSourceRevision } from '../sources/markdown-source';
import {
  AtlasAuthAccount,
  AtlasUser,
  AtlasWorkspace,
  AtlasWorkspaceMembership,
  AtlasWorkspaceInvitation,
  AtlasWorkspaceSource,
  AtlasWorkspaceContributor,
  AtlasWorkspaceSourceImport,
  AtlasWorkspaceProjectionRevision,
  AtlasWorkspaceModelConnection,
  AtlasItemChangeProposal,
  AtlasItemChangeProposalRevision,
  AtlasOutboundChange,
  AtlasChangeDelivery,
  AtlasChangeDeliveryEvent,
  type AtlasWorkspaceCapabilities,
  type AtlasWorkspaceRole,
} from '../workspace/workspace-entities';
import {
  atlasWorkspaceReadPolicies,
  type AtlasRuntimeAuthority,
} from '../workspace/workspace-read-policies';
import { AtlasItemTranslation } from '../translation/item-translation-entity';
import { proposePlanLink } from './plan-link-proposal';

import {
  AtlasExecutionStream,
  AtlasExecutionStreamActivity,
  AtlasExecutionStreamRoot,
  AtlasItem,
  AtlasPlan,
  AtlasPlanRelationBinding,
  AtlasShapingBinding,
  AtlasSourceChangeSet,
  AtlasSourceChangeSetApplication,
  AtlasSourceRecord,
  AtlasSourceRevision,
  AtlasSupportBinding,
  AtlasTypeBinding,
  EvidenceBinding,
  EvidenceBindingChanged,
  ProjectionReconciliationLock,
  ProjectionRevision,
  ProjectionSourceRevision,
  PullRequest,
  WebhookDelivery,
  type AtlasCapabilities,
  type AtlasMergedPullRequestInput,
  type AtlasReconciliationRequest,
  type AtlasReconciliationResult,
  type AtlasRepositoryPushInput,
} from './entities';

export * from './entities';

import { buildAtlasOntahiDatasetFromSource } from './atlas-dataset';
import {
  atlasItemContextQuery,
  atlasItemsTopologyQuery,
  atlasItemIndexQuery,
  atlasPlansTopologyQuery,
  atlasShapingTopologyQuery,
  atlasSupportTopologyQuery,
  atlasTypeTopologyQuery,
  atlasPlanRelationsTopologyQuery,
  atlasEvidenceQuery,
  latestProjectionRevisionQuery,
  latestWorkspaceProjectionRevisionQuery,
  atlasSourceRecordsQuery,
  atlasUserIdentityQuery,
  atlasExecutionStreamsQuery,
  atlasExecutionStreamByIdQuery,
  atlasArchivedExecutionStreamsQuery,
  atlasExecutionStreamRootsQuery,
  atlasExecutionStreamActivitiesQuery,
  atlasExecutionStreamPlansQuery,
  atlasExecutionStreamPullRequestsQuery,
  atlasWorkspaceSourcesQuery,
  type AtlasItemContext,
  type AtlasEvidenceProjection,
} from './atlas-queries';
import { projectAtlasTopology, type AtlasTopologyEdge } from './atlas-topology';

export { buildAtlasOntahiDataset, buildAtlasOntahiDatasetFromSource } from './atlas-dataset';
export type { AtlasItemContext, AtlasEvidenceProjection } from './atlas-queries';
export { projectAtlasTopology, type AtlasTopologyEdge } from './atlas-topology';

import type { AtlasObservedRelease } from '../github/release-evidence';
export { ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID, createAtlasPullRequestEvidenceMaterializer, type AtlasPullRequestEvidenceCheckpoint } from './atlas-dataset';

const serializeAtlasTimestamp = (value: unknown) =>
  value instanceof Date ? value.toISOString() : String(value);

export const atlasEntities = [
  AtlasUser,
  AtlasAuthAccount,
  AtlasWorkspace,
  AtlasWorkspaceMembership,
  AtlasWorkspaceInvitation,
  AtlasWorkspaceSource,
  AtlasWorkspaceContributor,
  AtlasWorkspaceSourceImport,
  AtlasWorkspaceProjectionRevision,
  AtlasWorkspaceModelConnection,
  AtlasItemChangeProposal,
  AtlasItemChangeProposalRevision,
  AtlasOutboundChange,
  AtlasChangeDelivery,
  AtlasChangeDeliveryEvent,
  AtlasExecutionStream,
  AtlasExecutionStreamActivity,
  AtlasExecutionStreamRoot,
  AtlasSourceRevision,
  AtlasSourceRecord,
  AtlasSourceChangeSet,
  AtlasSourceChangeSetApplication,
  AtlasItem,
  AtlasItemTranslation,
  ResourceQuota,
  AtlasPlan,
  AtlasShapingBinding,
  AtlasSupportBinding,
  AtlasTypeBinding,
  AtlasPlanRelationBinding,
  PullRequest,
  EvidenceBinding,
  ProjectionRevision,
  ProjectionSourceRevision,
  ProjectionReconciliationLock,
  WebhookDelivery,
] as const;

const composeAtlasOntahiApplication = <TStorage extends DataGraphDefaultStorage>(input: {
  capabilities: AtlasCapabilities;
  storage: TStorage;
  taskStorage: TaskStorage;
  tasks: TaskConfig;
}) => {
  const application = ontahi({
    storage: input.storage,
    tasks: input.tasks,
    capabilities: input.capabilities,
    entities: atlasEntities,
    events: [EvidenceBindingChanged],
  });
  const runtimeProtocol = createApplicationRuntimeProtocol<AtlasRuntimeAuthority>({
    application,
    policies: atlasWorkspaceReadPolicies,
    reportError: error => {
      console.error('Atlas runtime protocol execution failed.', error);
    },
  });

  return {
    application,
    runtimeProtocol,
    listWorkspaceSourceTaskRuns: (
      workspaceId: string,
      options: { limit?: number; statuses?: readonly TaskRunListItem['status'][] } = {},
    ) =>
      Effect.runPromise(
        input.taskStorage.listBySubject({
          subject: { type: 'atlas-workspace', id: workspaceId },
          statuses: options.statuses,
          limit: options.limit ?? 20,
        }),
      ),
    listItemChangeProposalTaskRuns: (
      itemId: string,
      options: { limit?: number; statuses?: readonly TaskRunListItem['status'][] } = {},
    ) =>
      Effect.runPromise(
        input.taskStorage.listBySubject({
          subject: { type: 'atlas-item', id: itemId },
          statuses: options.statuses,
          limit: options.limit ?? 20,
        }),
      ),
    getItemChangeProposalTaskRun: (runId: string) =>
      Effect.runPromise(
        input.taskStorage.getSnapshot({
          taskId: 'atlas.workspace.propose-item-change',
          runId,
        }),
      ),
    getWorkspaceSourceTaskRun: (ref: { taskId: string; runId: string }) =>
      Effect.runPromise(input.taskStorage.getSnapshot(ref)),
    listWorkspaceSources: (workspaceId: string) =>
      application.graph.read(
        atlasWorkspaceSourcesQuery(workspaceId),
      ),
    getUserIdentity: (id: string) =>
      application.graph.read(atlasUserIdentityQuery(id), {
        scope: 'atlas.identity.user',
      }),
    getExecutionStreams: async (
      userId: string,
      options: { limit?: number; selectedStreamId?: string | null } = {},
    ): Promise<AtlasExecutionStreamProjection[]> => {
      const limit = options.limit ?? 6;
      const boundedLimit = Math.max(1, Math.min(limit, 20));
      const [openStreams, recentStreams, archivedStreams, selectedStream] = await Promise.all([
        application.graph.read(atlasExecutionStreamsQuery(userId, 'open'), {
          scope: 'atlas.execution-streams.open',
        }),
        application.graph.read(
          atlasExecutionStreamsQuery(userId, 'closed').limit(boundedLimit),
          {
            scope: 'atlas.execution-streams.recent',
          },
        ),
        application.graph.read(
          atlasArchivedExecutionStreamsQuery(userId).limit(boundedLimit),
          {
            scope: 'atlas.execution-streams.archived',
          },
        ),
        options.selectedStreamId
          ? application.graph.read(
              atlasExecutionStreamByIdQuery(userId, options.selectedStreamId),
              { scope: 'atlas.execution-streams.selected' },
            )
          : Promise.resolve(null),
      ]);
      const streams = [
        ...new Map(
          [...openStreams, ...recentStreams, ...archivedStreams, ...(selectedStream ? [selectedStream] : [])]
            .map(stream => [stream.id, stream] as const),
        ).values(),
      ];
      const streamIds = streams.map(stream => stream.id);

      if (streamIds.length === 0) {
        return [];
      }

      const [roots, activities] = await Promise.all([
        application.graph.read(atlasExecutionStreamRootsQuery(streamIds), {
          scope: 'atlas.execution-stream-roots',
        }),
        application.graph.read(atlasExecutionStreamActivitiesQuery(streamIds), {
          scope: 'atlas.execution-stream-activities',
        }),
      ]);
      const planIds = [
        ...new Set([
          ...streams.flatMap(stream =>
            stream.currentFocusPlanId ? [stream.currentFocusPlanId] : [],
          ),
          ...roots.map(root => root.planId),
          ...activities.flatMap(activity => (activity.planId ? [activity.planId] : [])),
        ]),
      ];
      const pullRequestIds = [
        ...new Set(activities.map(activity => activity.pullRequestId)),
      ];
      const [plans, pullRequests] = await Promise.all([
        planIds.length > 0
          ? application.graph.read(atlasExecutionStreamPlansQuery(planIds), {
              scope: 'atlas.execution-stream-plans',
            })
          : Promise.resolve([]),
        pullRequestIds.length > 0
          ? application.graph.read(
              atlasExecutionStreamPullRequestsQuery(pullRequestIds),
              { scope: 'atlas.execution-stream-pull-requests' },
            )
          : Promise.resolve([]),
      ]);
      const plansById = new Map(plans.map(plan => [plan.id, plan] as const));
      const pullRequestsById = new Map(
        pullRequests.map(({ id, mergedAt, ...pullRequest }) => [
          id,
          { ...pullRequest, mergedAt: serializeAtlasTimestamp(mergedAt) },
        ] as const),
      );

      return streams.map(stream => ({
        id: stream.id,
        mode: stream.mode,
        status: stream.status,
        title: stream.title,
        openedAt: serializeAtlasTimestamp(stream.openedAt),
        closedAt: stream.closedAt ? serializeAtlasTimestamp(stream.closedAt) : null,
        archivedAt: stream.archivedAt
          ? serializeAtlasTimestamp(stream.archivedAt)
          : null,
        lastActivityAt: stream.lastActivityAt
          ? serializeAtlasTimestamp(stream.lastActivityAt)
          : null,
        updatedAt: serializeAtlasTimestamp(stream.updatedAt),
        currentFocusPlan: stream.currentFocusPlanId
          ? (plansById.get(stream.currentFocusPlanId) ?? null)
          : null,
        forkedFromStream: stream.forkedFromStream,
        roots: roots.flatMap(root =>
          root.streamId === stream.id && plansById.has(root.planId)
            ? [plansById.get(root.planId)!]
            : [],
        ),
        activities: activities
          .filter(activity => activity.streamId === stream.id)
          .map(activity => ({
            id: activity.id,
            attribution: activity.attribution,
            kind: activity.kind,
            occurredAt: serializeAtlasTimestamp(activity.occurredAt),
            plan: activity.planId ? (plansById.get(activity.planId) ?? null) : null,
            pullRequest: pullRequestsById.get(activity.pullRequestId) ?? null,
          })),
      }));
    },
    getItemContext: (semanticId: string): Promise<AtlasItemContext | null> =>
      application.graph.read(atlasItemContextQuery(semanticId), {
        scope: 'atlas.item-context',
      }),
    getItemContexts: async (): Promise<Record<string, AtlasItemContext | null>> => {
      const items = await application.graph.read(atlasItemIndexQuery, {
        scope: 'atlas.item-context-index',
      });

      return Object.fromEntries(
        await Promise.all(
          items.map(
            async item =>
              [
                item.semanticId,
                await application.graph.read(atlasItemContextQuery(item.semanticId), {
                  scope: 'atlas.item-context-index',
                }),
              ] as const,
          ),
        ),
      );
    },
    getProjectionSnapshot: async (): Promise<PlanWorkstreamSnapshot | null> => {
      const revision = await application.graph.read(latestProjectionRevisionQuery, {
        scope: 'atlas.projection.latest',
      });

      if (!revision) {
        return null;
      }

      return JSON.parse(revision.snapshotJson) as PlanWorkstreamSnapshot;
    },
    getWorkspaceProjectionSnapshot: async (
      workspaceId: string,
    ): Promise<PlanWorkstreamSnapshot | null> => {
      const revision = await application.graph.read(
        latestWorkspaceProjectionRevisionQuery(workspaceId),
        { scope: 'atlas.workspace-projection.latest' },
      );
      return revision
        ? (JSON.parse(revision.snapshotJson) as PlanWorkstreamSnapshot)
        : null;
    },
    getSourceRecords: async (): Promise<NormalizedAtlasSourceRecord[]> =>
      (await application.graph.read(atlasSourceRecordsQuery, {
        scope: 'atlas.source-records',
      })).map(record => ({
        canonicalPath: record.canonicalPath,
        content: record.content,
        sourceFilePath: record.sourceFilePath ?? undefined,
        sourceId: record.sourceId,
        sourcePath: record.sourcePath,
      })),
    getTopologyEdges: async (): Promise<AtlasTopologyEdge[]> => {
      const [items, plans, shapingBindings, supportBindings, typeBindings, planRelationBindings] =
        await Promise.all([
          application.graph.read(atlasItemsTopologyQuery, { scope: 'atlas.topology.items' }),
          application.graph.read(atlasPlansTopologyQuery, { scope: 'atlas.topology.plans' }),
          application.graph.read(atlasShapingTopologyQuery, {
            scope: 'atlas.topology.shaping-bindings',
          }),
          application.graph.read(atlasSupportTopologyQuery, {
            scope: 'atlas.topology.support-bindings',
          }),
          application.graph.read(atlasTypeTopologyQuery, {
            scope: 'atlas.topology.type-bindings',
          }),
          application.graph.read(atlasPlanRelationsTopologyQuery, {
            scope: 'atlas.topology.plan-relation-bindings',
          }),
        ]);

      return projectAtlasTopology({
        items,
        plans,
        shapingBindings,
        supportBindings,
        typeBindings,
        planRelationBindings,
      });
    },
    getEvidence: async (): Promise<AtlasEvidenceProjection[]> =>
      (await application.graph.read(atlasEvidenceQuery, {
        scope: 'atlas.evidence-bindings',
      })).flatMap(binding => {
        if (!binding.pullRequest) {
          return [];
        }

        return [
          {
            id: binding.id,
            kind: binding.kind,
            provenance: binding.provenance,
            targetNodeId: binding.targetNodeId,
            pullRequest: binding.pullRequest,
          },
        ];
      }),
  };
};

export const createAtlasOntahiApplicationWithStorage = <
  TStorage extends DataGraphDefaultStorage,
>(input: {
  capabilities: AtlasCapabilities;
  storage: TStorage;
  taskStorage?: TaskStorage;
  tasks?: TaskConfig;
}) => {
  const taskStorage = input.taskStorage ?? createInMemoryTaskStorage();
  return composeAtlasOntahiApplication({
    ...input,
    taskStorage,
    tasks: input.tasks ?? { runtime: createInProcessTaskRuntime({ storage: taskStorage }) },
  });
};

export const createAtlasOntahiApplication = (
  records: NormalizedAtlasSourceRecord[],
  options: {
    assistantProvider?: NonNullable<AtlasWorkspaceCapabilities['runtime']['assistant']>['provider'];
    agentRuntime?: NonNullable<AtlasWorkspaceCapabilities['runtime']['agent']>['runtime'];
    agentWorkspaceEnabled?: NonNullable<AtlasWorkspaceCapabilities['runtime']['agent']>['workspaceEnabled'];
    changeDeliveryPublisher?: AtlasWorkspaceCapabilities['runtime']['changeDeliveryPublisher'];
    workspaceProjection?: AtlasWorkspaceCapabilities['runtime']['workspaceProjection'];
    workspaceRoleFor?: (
      userId: string,
      workspaceId: string,
    ) => Effect.Effect<AtlasWorkspaceRole | null>;
    workspaceCreated?: NonNullable<
      AtlasWorkspaceCapabilities['runtime']['workspaceAdministration']
    >['created'];
    workspaceDeleted?: NonNullable<
      AtlasWorkspaceCapabilities['runtime']['workspaceAdministration']
    >['deleted'];
    invalidatePresentation?: () => void;
    invalidateRepository?: (repositoryFullName: string) => void;
    loadedSourceRevisions?: AtlasLoadedSourceRevision[];
    observedPullRequests?: AtlasObservedPullRequest[];
    observedReleases?: AtlasObservedRelease[];
  } = {},
) => {
  const source = parseAtlasSourceRecords(records);
  const dataset = buildAtlasOntahiDatasetFromSource(
    source,
    records,
    options.observedPullRequests,
    options.loadedSourceRevisions,
    options.observedReleases,
  );
  const storage = createInMemoryDataGraphStorage({
    dataset,
  });
  const taskStorage = createInMemoryTaskStorage();
  const projectionRevisionId = String(
    (dataset.ProjectionRevision as Array<{ id: string }> | undefined)?.[0]?.id ??
      'projection:in-memory:empty',
  );
  const application = composeAtlasOntahiApplication({
    storage,
    taskStorage,
    tasks: { runtime: createInProcessTaskRuntime({ storage: taskStorage }) },
    capabilities: {
      runtime: {
        ...(options.agentRuntime ? { agent: {
          runtime: options.agentRuntime,
          workspaceEnabled: options.agentWorkspaceEnabled ?? (() => true),
        } } : {}),
        ...(options.workspaceProjection ? { workspaceProjection: options.workspaceProjection } : {}),
        ...(options.changeDeliveryPublisher ? { changeDeliveryPublisher: options.changeDeliveryPublisher } : {}),
        ...(options.assistantProvider ? { assistant: {
          provider: options.assistantProvider,
          authorize: (_userId, workspaceId) =>
            Effect.succeed(
              workspaceId === '00000000-0000-4000-8000-000000000137',
            ),
          retrieveDocuments: question =>
            Effect.sync(() => {
              const recordsById = new Map(
                dataset.AtlasSourceRecord.map(record => [record.id, record]),
              );
              return retrieveRelevantAssistantDocuments(
                question,
                [
                  ...dataset.AtlasItem.flatMap(item => {
                    const record = recordsById.get(item.sourceRecordId);
                    return record ? [{
                      id: item.id,
                      path: record.sourcePath,
                      title: item.title,
                      status: item.status,
                      markdown: record.content,
                    }] : [];
                  }),
                  ...dataset.AtlasPlan.flatMap(plan => {
                    const record = recordsById.get(plan.sourceRecordId);
                    return record ? [{
                      id: plan.id,
                      path: plan.path,
                      title: plan.title,
                      status: plan.status,
                      markdown: record.content,
                    }] : [];
                  }),
                ],
              );
            }),
        } } : {}),
        workspaceAuthorization: {
          roleFor:
            options.workspaceRoleFor ??
            ((_userId, workspaceId) =>
              Effect.succeed(
                workspaceId === '00000000-0000-4000-8000-000000000137'
                  ? 'owner'
                  : null,
              )),
        },
        workspaceAdministration: options.workspaceCreated || options.workspaceDeleted
          ? { created: options.workspaceCreated, deleted: options.workspaceDeleted }
          : undefined,
        projection: {
          reconcile: request =>
            Effect.sync(() => {
              if (request.webhook) {
                options.invalidateRepository?.(request.webhook.repositoryFullName);
              }
              options.invalidatePresentation?.();

              return {
                duplicate: false,
                evidenceBindingCount: (dataset.EvidenceBinding ?? []).length,
                invalidated: Boolean(request.webhook),
                itemCount: (dataset.AtlasItem ?? []).length,
                planCount: (dataset.AtlasPlan ?? []).length,
                projectionRevisionId,
                repositoryFullName: request.webhook?.repositoryFullName ?? null,
                sourceCount: (dataset.AtlasSourceRevision ?? []).length,
              };
            }),
        },
        proposals: {
          linkPlanToItem: (input: { itemSemanticId: string; planPath: string }) =>
            Effect.sync(() => proposePlanLink(source, input)),
        },
      },
    },
  });

  return application;
};
