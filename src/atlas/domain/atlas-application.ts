import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

import {
  createInMemoryDataGraphStorage,
  createReplicatedVersionedMaterializerRunner,
  type DataGraphDefaultStorage,
  type ReplicatedVersionedModelSnapshot,
  field,
  graphSchema,
  query,
  selectionNot,
} from '@ontahi/core';
import {
  createInMemoryTaskStorage,
  createInProcessTaskRuntime,
  createApplicationRuntimeProtocol,
  entity,
  event,
  ontahi,
  readReplicatedEntityDependencies,
  relation,
  type TaskConfig,
  type TaskRunListItem,
  type TaskStorage,
} from '@ontahi/core/runtime/server';
import { Effect } from 'effect';

import {
  buildPlanWorkstreamSnapshotFromParsedSource,
  parseAtlasSourceRecords,
  type ParsedAtlasItem,
  type ParsedPlan,
  type ParsedAtlasSource,
} from '../markdown/build-snapshot';
import type {
  AtlasAcceptedPullRequestEvidence,
  AtlasObservedPullRequest,
} from '../github/pull-request-evidence';
import type { AtlasObservedRelease } from '../github/release-evidence';
import type { PlanWorkstreamSnapshot } from '../model/snapshot';
import { retrieveRelevantPlanDocuments } from '../model/plan-assistant';
import type {
  AtlasExecutionStreamProjection,
} from '../model/execution-stream';
import {
  AtlasExecutionStreamCloseInputSchema,
  AtlasExecutionStreamCloseOutputSchema,
  AtlasExecutionStreamForkInputSchema,
  AtlasExecutionStreamForkOutputSchema,
  AtlasExecutionStreamSetArchivedInputSchema,
  AtlasExecutionStreamSetArchivedOutputSchema,
  resolveExecutionStreamForkPlans,
} from '../model/execution-stream';
import type { NormalizedAtlasSourceRecord } from '../sources/normalized-source';
import {
  isAtlasItemMarkdownPath,
  isAtlasPackageManifestPath,
  type AtlasLoadedSourceRevision,
} from '../sources/markdown-source';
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
  type AtlasWorkspaceCapabilities,
  type AtlasWorkspaceRole,
} from '../workspace/workspace-entities';
import { deriveWorkspaceContributors } from '../workspace/workspace-contributors';
import {
  atlasWorkspaceReadPolicies,
  type AtlasRuntimeAuthority,
} from '../workspace/workspace-read-policies';
import {
  proposePlanLink,
  type AtlasPlanLinkProposal,
} from './plan-link-proposal';

export type AtlasCapabilities = {
  runtime: {
    assistant?: NonNullable<AtlasWorkspaceCapabilities['runtime']['assistant']>;
    workspaceAdministration?: AtlasWorkspaceCapabilities['runtime']['workspaceAdministration'];
    workspaceAuthorization: AtlasWorkspaceCapabilities['runtime']['workspaceAuthorization'];
    projection: {
      reconcile(input: AtlasReconciliationRequest): Effect.Effect<AtlasReconciliationResult>;
    };
    proposals: {
      linkPlanToItem(input: {
        itemSemanticId: string;
        planPath: string;
      }): Effect.Effect<AtlasPlanLinkProposal>;
    };
  };
};

export type AtlasMergedPullRequestInput = {
  authorProviderAccountId: string | null;
  authorLogin: string | null;
  body: string | null;
  deliveryId: string | null;
  installationId: string;
  mergeCommitSha: string | null;
  mergedAt: string;
  number: number;
  repositoryFullName: string;
  title: string;
  url: string;
};

export type AtlasRepositoryPushInput = {
  after: string;
  before: string;
  deliveryId: string | null;
  installationId: string;
  ref: string;
  repositoryFullName: string;
};

export type AtlasReconciliationTrigger =
  | 'bootstrap'
  | 'catch-up'
  | 'manual'
  | 'rebuild'
  | 'webhook';

export type AtlasReconciliationRequest = {
  catchUpSince?: string | null;
  trigger: AtlasReconciliationTrigger;
  webhook?: AtlasMergedPullRequestInput | AtlasRepositoryPushInput;
};

export type AtlasReconciliationResult = {
  duplicate: boolean;
  evidenceBindingCount: number;
  invalidated: boolean;
  itemCount: number;
  planCount: number;
  projectionRevisionId: string;
  repositoryFullName: string | null;
  sourceCount: number;
};

const sourceRevisionFields = {
  id: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  repository: field.nullable(field.string()),
  authority: field.enum(['markdown', 'github']),
  revision: field.nonEmptyString({ trim: true }),
  revisionKind: field.enum(['git', 'content-sha256']),
  observedAt: field.nonEmptyString({ trim: true }),
};

const sourceRecordFields = {
  id: field.id(),
  canonicalPath: field.nonEmptyString({ trim: true }),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourcePath: field.nonEmptyString({ trim: true }),
  sourceFilePath: field.nullable(field.string()),
  recordKind: field.enum(['item', 'plan', 'other']),
  content: field.string(),
  contentHash: field.nonEmptyString({ trim: true }),
};

const sourceChangeSetFields = {
  id: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  baseSourceRevisionId: field.id(),
  targetSourceRevisionId: field.id(),
  operationCount: field.number(),
  operationsJson: field.string(),
  provenanceJson: field.string(),
  provider: field.enum(['github']),
  providerDeliveryId: field.nullable(field.string()),
  unitOfWorkId: field.nullable(field.string()),
  sessionId: field.nullable(field.string()),
  principalId: field.nullable(field.string()),
  observedAt: field.nonEmptyString({ trim: true }),
};

const sourceChangeSetApplicationFields = {
  id: field.id(),
  changeSetId: field.id(),
  projectionRevisionId: field.id(),
  status: field.enum(['applied', 'duplicate']),
  appliedAt: field.nonEmptyString({ trim: true }),
  diagnosticsJson: field.string(),
};

const atlasItemFields = {
  id: field.id(),
  semanticId: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  kind: field.nonEmptyString({ trim: true }),
  status: field.nonEmptyString({ trim: true }),
  parentId: field.nullable(field.id()),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const atlasPlanFields = {
  id: field.id(),
  path: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  status: field.nonEmptyString({ trim: true }),
  parentPlanId: field.nullable(field.id()),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const shapingBindingFields = {
  id: field.id(),
  itemId: field.id(),
  planId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const supportBindingFields = {
  id: field.id(),
  sourceItemId: field.id(),
  targetItemId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const typeBindingFields = {
  id: field.id(),
  sourceItemId: field.id(),
  targetItemId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const planRelationBindingFields = {
  id: field.id(),
  sourcePlanId: field.id(),
  targetPlanId: field.id(),
  kind: field.enum(['follow-up', 'related']),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceRevisionId: field.id(),
  sourceRecordId: field.id(),
};

const pullRequestFields = {
  id: field.id(),
  authorAvatarUrl: field.nullable(field.string()),
  authorProviderAccountId: field.nullable(field.string()),
  authorLogin: field.nullable(field.string()),
  mergeCommitSha: field.nullable(field.string()),
  mergedByAvatarUrl: field.nullable(field.string()),
  mergedByLogin: field.nullable(field.string()),
  mergedAt: field.nonEmptyString({ trim: true }),
  number: field.number(),
  repositoryFullName: field.nonEmptyString({ trim: true }),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceAuthority: field.enum(['github']),
  sourceRevision: field.nonEmptyString({ trim: true }),
  observedAt: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  url: field.nonEmptyString({ trim: true }),
};

const evidenceBindingFields = {
  id: field.id(),
  pullRequestId: field.id(),
  itemId: field.nullable(field.id()),
  planId: field.nullable(field.id()),
  targetNodeId: field.nonEmptyString({ trim: true }),
  targetKind: field.enum(['item', 'plan']),
  kind: field.enum(['implements', 'shapes']),
  provenance: field.enum(['explicit']),
  sourceId: field.nonEmptyString({ trim: true }),
  sourceAuthority: field.enum(['github']),
  sourceRevision: field.nonEmptyString({ trim: true }),
};

const projectionRevisionFields = {
  id: field.id(),
  trigger: field.enum(['bootstrap', 'catch-up', 'manual', 'rebuild', 'webhook']),
  sourceRevisionSetHash: field.nonEmptyString({ trim: true }),
  snapshotJson: field.string(),
  diagnosticsJson: field.string(),
  startedAt: field.nonEmptyString({ trim: true }),
  completedAt: field.nonEmptyString({ trim: true }),
  status: field.enum(['completed', 'degraded']),
};

const projectionSourceRevisionFields = {
  id: field.id(),
  projectionRevisionId: field.id(),
  sourceRevisionId: field.id(),
  sourceId: field.nonEmptyString({ trim: true }),
};

const projectionReconciliationLockFields = {
  id: field.id(),
  processingToken: field.nonEmptyString({ trim: true }),
  acquiredAt: field.nonEmptyString({ trim: true }),
};

const webhookDeliveryFields = {
  id: field.id(),
  provider: field.enum(['github']),
  event: field.nonEmptyString({ trim: true }),
  sourceId: field.nullable(field.string()),
  sourceRevision: field.nullable(field.string()),
  repositoryFullName: field.nonEmptyString({ trim: true }),
  processingToken: field.nonEmptyString({ trim: true }),
  receivedAt: field.nonEmptyString({ trim: true }),
  processedAt: field.nullable(field.string()),
  projectionRevisionId: field.nullable(field.id()),
};

const atlasExecutionStreamFields = {
  id: field.id(),
  userId: field.id(),
  mode: field.enum(['implicit', 'explicit']),
  status: field.enum(['open', 'closed']),
  title: field.nonEmptyString({ trim: true }),
  currentFocusPlanId: field.nullable(field.id()),
  forkedFromStreamId: field.nullable(field.id()),
  openedAt: field.nonEmptyString({ trim: true }),
  closedAt: field.nullable(field.string()),
  archivedAt: field.nullable(field.string()),
  lastActivityAt: field.nullable(field.string()),
  createdAt: field.nonEmptyString({ trim: true }),
  updatedAt: field.nonEmptyString({ trim: true }),
};

const atlasExecutionStreamRootFields = {
  id: field.id(),
  streamId: field.id(),
  planId: field.id(),
  addedAt: field.nonEmptyString({ trim: true }),
};

const atlasExecutionStreamActivityFields = {
  id: field.id(),
  streamId: field.id(),
  pullRequestId: field.id(),
  planId: field.nullable(field.id()),
  kind: field.enum(['pull-request-merged']),
  attribution: field.enum(['implicit-single-open', 'explicit-directive']),
  occurredAt: field.nonEmptyString({ trim: true }),
  createdAt: field.nonEmptyString({ trim: true }),
};

const MergedPullRequestInputSchema = graphSchema.object({
  authorProviderAccountId: graphSchema.nullable(field.string()),
  authorLogin: graphSchema.nullable(field.string()),
  body: graphSchema.nullable(field.string()),
  deliveryId: graphSchema.nullable(field.string()),
  installationId: field.nonEmptyString({ trim: true }),
  mergeCommitSha: graphSchema.nullable(field.string()),
  mergedAt: field.nonEmptyString({ trim: true }),
  number: field.number(),
  repositoryFullName: field.nonEmptyString({ trim: true }),
  title: field.nonEmptyString({ trim: true }),
  url: field.nonEmptyString({ trim: true }),
});

const MergedPullRequestOutputSchema = graphSchema.value('MergedPullRequestRefresh', {
  duplicate: field.boolean(),
  evidenceBindingCount: field.number(),
  invalidated: field.boolean(),
  itemCount: field.number(),
  planCount: field.number(),
  projectionRevisionId: field.nonEmptyString({ trim: true }),
  repositoryFullName: graphSchema.nullable(field.string()),
  sourceCount: field.number(),
});

const ReconcileProjectionInputSchema = graphSchema.object({
  catchUpSince: graphSchema.nullable(field.string()),
  trigger: field.enum(['bootstrap', 'catch-up', 'manual', 'rebuild']),
});

const RepositoryPushInputSchema = graphSchema.object({
  after: field.nonEmptyString({ trim: true }),
  before: field.nonEmptyString({ trim: true }),
  deliveryId: graphSchema.nullable(field.string()),
  installationId: field.nonEmptyString({ trim: true }),
  ref: field.nonEmptyString({ trim: true }),
  repositoryFullName: field.nonEmptyString({ trim: true }),
});

const AtlasPlanLinkProposalSchema = graphSchema.value('AtlasPlanLinkProposal', {
  itemSemanticId: field.nonEmptyString({ trim: true }),
  patch: field.string(),
  planPath: field.nonEmptyString({ trim: true }),
  planReference: field.nonEmptyString({ trim: true }),
  sourceId: field.nonEmptyString({ trim: true }),
  sourcePath: field.nonEmptyString({ trim: true }),
  status: field.enum(['already-linked', 'proposed']),
});

const AtlasItemRef = entity.ref('AtlasItem', { fields: atlasItemFields });
const AtlasPlanRef = entity.ref('AtlasPlan');
const EvidenceBindingRef = entity.ref('EvidenceBinding');
const AtlasExecutionStreamRef = entity.ref('AtlasExecutionStream', {
  fields: atlasExecutionStreamFields,
});
const AtlasExecutionStreamActivityRef = entity.ref('AtlasExecutionStreamActivity', {
  fields: atlasExecutionStreamActivityFields,
});
const AtlasExecutionStreamRootRef = entity.ref('AtlasExecutionStreamRoot', {
  fields: atlasExecutionStreamRootFields,
});

export const AtlasSourceRevision = entity({
  name: 'AtlasSourceRevision',
  fields: sourceRevisionFields,
});

export const AtlasSourceRecord = entity({
  name: 'AtlasSourceRecord',
  fields: sourceRecordFields,
  relations: {
    revision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
  },
});

export const AtlasSourceChangeSet = entity({
  name: 'AtlasSourceChangeSet',
  fields: sourceChangeSetFields,
  relations: {
    baseRevision: relation.belongsTo(AtlasSourceRevision, { via: 'baseSourceRevisionId' }),
    targetRevision: relation.belongsTo(AtlasSourceRevision, { via: 'targetSourceRevisionId' }),
  },
});

export const AtlasPlan = entity({
  name: 'AtlasPlan',
  fields: atlasPlanFields,
  relations: {
    parent: relation.belongsTo(AtlasPlanRef, { via: 'parentPlanId' }),
    children: relation.hasMany(AtlasPlanRef, { via: 'parentPlanId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasExecutionStream = entity({
  name: 'AtlasExecutionStream',
  fields: atlasExecutionStreamFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    user: relation.belongsTo(AtlasUser, { via: 'userId' }),
    currentFocusPlan: relation.belongsTo(AtlasPlan, { via: 'currentFocusPlanId' }),
    forkedFrom: relation.belongsTo(AtlasExecutionStreamRef, {
      via: 'forkedFromStreamId',
    }),
    forks: relation.hasMany(AtlasExecutionStreamRef, { via: 'forkedFromStreamId' }),
    activities: relation.hasMany(AtlasExecutionStreamActivityRef, { via: 'streamId' }),
    roots: relation.hasMany(AtlasExecutionStreamRootRef, { via: 'streamId' }),
  },
  uses: {
    entities: {
      AtlasPlan,
      AtlasExecutionStreamActivity: AtlasExecutionStreamActivityRef,
      AtlasExecutionStreamRoot: AtlasExecutionStreamRootRef,
    },
  },
  operations: ({ operation, commands, entities, app }) => ({
    close: operation({
      description: 'Close one User-owned Atlas execution stream',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamCloseInputSchema,
      output: AtlasExecutionStreamCloseOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can close an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ id }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can close an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(id))
          .limit(1)
          .run();
        const stream = matches[0];

        if (!stream || stream.userId !== principal.subject) {
          return yield* app.operation.fail(
            'not_found',
            'Execution stream not found.',
          );
        }

        if (stream.status === 'closed') {
          return { id: stream.id, closed: true, closedAt: stream.closedAt };
        }

        const closedAt = new Date().toISOString();
        yield* commands
          .where(candidate => candidate.id.eq(stream.id))
          .updateOne({
            status: 'closed',
            closedAt,
            updatedAt: closedAt,
          })
          .run();

        return { id: stream.id, closed: true, closedAt };
      },
    }),
    fork: operation({
      description: 'Fork selected Plans into a new explicit User-owned Atlas Session',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamForkInputSchema,
      output: AtlasExecutionStreamForkOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can fork an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ sourceStreamId, title, planIds }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can fork an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(sourceStreamId))
          .limit(1)
          .run();
        const sourceStream = matches[0];

        if (!sourceStream || sourceStream.userId !== principal.subject) {
          return yield* app.operation.fail('not_found', 'Execution stream not found.');
        }

        if (sourceStream.status !== 'open') {
          return yield* app.operation.fail(
            'invalid_state',
            'Only an open execution stream can be forked.',
          );
        }

        const [sourceRoots, sourceActivities, plans] = yield* Effect.all([
          entities.AtlasExecutionStreamRoot.where(root =>
            root.streamId.eq(sourceStream.id),
          ).run(),
          entities.AtlasExecutionStreamActivity.where(activity =>
            activity.streamId.eq(sourceStream.id),
          ).run(),
          entities.AtlasPlan.all().run(),
        ]);
        const forkPlans = resolveExecutionStreamForkPlans({
          plans,
          selectedPlanIds: planIds,
          sourcePlanIds: [
            ...sourceRoots.map(root => root.planId),
            ...sourceActivities.flatMap(activity =>
              activity.planId ? [activity.planId] : [],
            ),
            ...(sourceStream.currentFocusPlanId ? [sourceStream.currentFocusPlanId] : []),
          ],
        });

        if (!forkPlans) {
          return yield* app.operation.fail(
            'invalid_input',
            'Select at least one Plan from the source execution stream.',
          );
        }

        const timestamp = new Date().toISOString();
        const id = randomUUID();
        yield* app.graph.transaction(
          Effect.gen(function* () {
            yield* commands
              .insert({
                id,
                userId: principal.subject,
                mode: 'explicit',
                status: 'open',
                title,
                currentFocusPlanId: forkPlans[0].id,
                forkedFromStreamId: sourceStream.id,
                openedAt: timestamp,
                closedAt: null,
                archivedAt: null,
                lastActivityAt: null,
                createdAt: timestamp,
                updatedAt: timestamp,
              })
              .run();
            yield* entities.AtlasExecutionStreamRoot.insertMany(
              forkPlans.map(plan => ({
                id: `execution-stream-root:${id}:${plan.id}`,
                streamId: id,
                planId: plan.id,
                addedAt: timestamp,
              })),
            ).run();
          }),
        );

        return {
          forkedFromStreamId: sourceStream.id,
          id,
          rootPlanIds: forkPlans.map(plan => plan.id),
          title,
        };
      },
    }),
    setArchived: operation({
      description: 'Archive or unarchive one User-owned Atlas Session',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamSetArchivedInputSchema,
      output: AtlasExecutionStreamSetArchivedOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can archive an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ id, archived }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can archive an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(id))
          .limit(1)
          .run();
        const stream = matches[0];

        if (!stream || stream.userId !== principal.subject) {
          return yield* app.operation.fail('not_found', 'Execution stream not found.');
        }

        if ((stream.archivedAt !== null) === archived) {
          return {
            id: stream.id,
            archived,
            archivedAt: stream.archivedAt
              ? serializeAtlasTimestamp(stream.archivedAt)
              : null,
          };
        }

        const updatedAt = new Date().toISOString();
        const archivedAt = archived ? updatedAt : null;
        yield* commands
          .where(candidate => candidate.id.eq(stream.id))
          .updateOne({ archivedAt, updatedAt })
          .run();

        return { id: stream.id, archived, archivedAt };
      },
    }),
  }),
});

export const AtlasExecutionStreamRoot = entity({
  name: 'AtlasExecutionStreamRoot',
  fields: atlasExecutionStreamRootFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    stream: relation.belongsTo(AtlasExecutionStream, { via: 'streamId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
  },
});

export const AtlasShapingBinding = entity({
  name: 'AtlasShapingBinding',
  fields: shapingBindingFields,
  relations: {
    item: relation.belongsTo(AtlasItemRef, { via: 'itemId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasSupportBinding = entity({
  name: 'AtlasSupportBinding',
  fields: supportBindingFields,
  relations: {
    source: relation.belongsTo(AtlasItemRef, { via: 'sourceItemId' }),
    target: relation.belongsTo(AtlasItemRef, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasTypeBinding = entity({
  name: 'AtlasTypeBinding',
  fields: typeBindingFields,
  relations: {
    source: relation.belongsTo(AtlasItemRef, { via: 'sourceItemId' }),
    target: relation.belongsTo(AtlasItemRef, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const AtlasPlanRelationBinding = entity({
  name: 'AtlasPlanRelationBinding',
  fields: planRelationBindingFields,
  relations: {
    source: relation.belongsTo(AtlasPlan, { via: 'sourcePlanId' }),
    target: relation.belongsTo(AtlasPlan, { via: 'targetPlanId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
});

export const EvidenceBindingChanged = event.define({
  id: 'atlas.evidence-binding.changed',
  version: 1,
  description: 'An Atlas evidence relationship was created or removed.',
  payload: graphSchema.object({
    bindingId: field.id(),
    action: field.enum(['created', 'deleted']),
  }),
});

export const PullRequest = entity({
  name: 'PullRequest',
  fields: pullRequestFields,
  replicated: {
    source: (pullRequests: readonly AtlasObservedPullRequest[]) => pullRequests.map(pullRequest => ({
      id: pullRequest.id,
      authorAvatarUrl: pullRequest.authorAvatarUrl,
      authorProviderAccountId: pullRequest.authorProviderAccountId,
      authorLogin: pullRequest.authorLogin,
      mergeCommitSha: pullRequest.mergeCommitSha,
      mergedByAvatarUrl: pullRequest.mergedByAvatarUrl,
      mergedByLogin: pullRequest.mergedByLogin,
      mergedAt: pullRequest.mergedAt,
      number: pullRequest.number,
      repositoryFullName: pullRequest.repositoryFullName,
      sourceId: pullRequest.sourceId,
      sourceAuthority: 'github' as const,
      sourceRevision: pullRequest.mergeCommitSha ?? pullRequest.mergedAt,
      observedAt: pullRequest.mergedAt,
      title: pullRequest.title,
      url: pullRequest.url,
    })),
  },
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.evidence',
  },
  uses: {
    capabilities: {} as AtlasCapabilities,
  },
  relations: {
    evidenceBindings: relation.hasMany(EvidenceBindingRef, { via: 'pullRequestId' }),
    executionStreamActivities: relation.hasMany(AtlasExecutionStreamActivityRef, {
      via: 'pullRequestId',
    }),
  },
  operations: ({ operation, ingress, app }) => ({
    refreshAfterMerge: operation({
      description: 'Invalidate Atlas source and PR evidence after a merged GitHub pull request',
      input: MergedPullRequestInputSchema,
      output: MergedPullRequestOutputSchema,
      ingress: [
        ingress.http({
          method: 'POST',
          route: '/api/ingress/github/webhook',
          provider: 'github-webhook',
          channel: 'source-control.pull-request.merged',
        }),
      ],
      *run(input) {
        return yield* app.runtime.projection.reconcile({
          trigger: 'webhook',
          webhook: input,
        });
      },
    }),
  }),
});

export const EvidenceBinding = entity({
  name: 'EvidenceBinding',
  fields: evidenceBindingFields,
  replicated: {
    from: () => [PullRequest, AtlasPlan, AtlasItem],
    derive: ({ bindings, pullRequests }: ResolvedPullRequestEvidence) => {
      const byId = new Map(pullRequests.map(pullRequest => [pullRequest.id, pullRequest]));
      return bindings.map(binding => {
        const pullRequest = byId.get(binding.pullRequestId);
        if (!pullRequest) {
          throw new Error(`Evidence binding ${binding.id} has no Pull Request source.`);
        }
        return {
          ...binding,
          sourceId: pullRequest.sourceId,
          sourceAuthority: 'github' as const,
          sourceRevision: pullRequest.mergeCommitSha ?? pullRequest.mergedAt,
        };
      });
    },
  },
  reactions: ({ created, deleted }) => [
    created({ id: 'atlas.evidence-binding.created', delivery: 'inline' }).emit(
      EvidenceBindingChanged,
      ({ delta }) => ({ bindingId: String(delta.created[0]?.values.id), action: 'created' as const }),
    ),
    deleted({ id: 'atlas.evidence-binding.deleted', delivery: 'inline' }).emit(
      EvidenceBindingChanged,
      ({ delta }) => ({ bindingId: String(delta.deleted[0]?.values.id), action: 'deleted' as const }),
    ),
  ],
  relations: {
    item: relation.belongsTo(AtlasItemRef, { via: 'itemId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
    pullRequest: relation.belongsTo(PullRequest, { via: 'pullRequestId' }),
  },
});

export const AtlasExecutionStreamActivity = entity({
  name: 'AtlasExecutionStreamActivity',
  fields: atlasExecutionStreamActivityFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    stream: relation.belongsTo(AtlasExecutionStream, { via: 'streamId' }),
    pullRequest: relation.belongsTo(PullRequest, { via: 'pullRequestId' }),
    plan: relation.belongsTo(AtlasPlan, { via: 'planId' }),
  },
});

export const AtlasItem = entity({
  name: 'AtlasItem',
  fields: atlasItemFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'bridge',
    layer: 'atlas',
  },
  uses: {
    capabilities: {} as AtlasCapabilities,
    entities: { AtlasPlan },
  },
  relations: {
    parent: relation.belongsTo(AtlasItemRef, { via: 'parentId' }),
    children: relation.hasMany(AtlasItemRef, { via: 'parentId' }),
    shapingBindings: relation.hasMany(AtlasShapingBinding, { via: 'itemId' }),
    outgoingSupportBindings: relation.hasMany(AtlasSupportBinding, { via: 'sourceItemId' }),
    incomingSupportBindings: relation.hasMany(AtlasSupportBinding, { via: 'targetItemId' }),
    outgoingTypeBindings: relation.hasMany(AtlasTypeBinding, { via: 'sourceItemId' }),
    incomingTypeBindings: relation.hasMany(AtlasTypeBinding, { via: 'targetItemId' }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
    sourceRecord: relation.belongsTo(AtlasSourceRecord, { via: 'sourceRecordId' }),
  },
  operations: ({ self, entities, operation, app }) => ({
    proposePlanLink: operation({
      input: graphSchema.object({
        item: graphSchema.existingRef(self),
        plan: graphSchema.existingRef(entities.AtlasPlan),
      }),
      output: AtlasPlanLinkProposalSchema,
      *run({ item, plan }) {
        const { after: _after, before: _before, ...proposal } = yield*
          app.runtime.proposals.linkPlanToItem({
            itemSemanticId: item.semanticId,
            planPath: plan.path,
          });

        return proposal;
      },
    }),
  }),
});

export const ProjectionRevision = entity({
  name: 'ProjectionRevision',
  fields: projectionRevisionFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.projection',
  },
  uses: {
    capabilities: {} as AtlasCapabilities,
  },
  operations: ({ operation, ingress, app }) => ({
    reconcile: operation({
      description: 'Reconcile registered Atlas authorities into the durable projection',
      input: ReconcileProjectionInputSchema,
      output: MergedPullRequestOutputSchema,
      *run(input) {
        return yield* app.runtime.projection.reconcile(input);
      },
    }),
    refreshAfterPush: operation({
      description: 'Reconcile Atlas sources after a signed repository push',
      input: RepositoryPushInputSchema,
      output: MergedPullRequestOutputSchema,
      ingress: [
        ingress.http({
          method: 'POST',
          route: '/api/ingress/github/webhook',
          provider: 'github-webhook',
          channel: 'source-control.repository.pushed',
        }),
      ],
      *run(input) {
        return yield* app.runtime.projection.reconcile({
          trigger: 'webhook',
          webhook: input,
        });
      },
    }),
  }),
});

export const AtlasSourceChangeSetApplication = entity({
  name: 'AtlasSourceChangeSetApplication',
  fields: sourceChangeSetApplicationFields,
  relations: {
    changeSet: relation.belongsTo(AtlasSourceChangeSet, { via: 'changeSetId' }),
    projectionRevision: relation.belongsTo(ProjectionRevision, {
      via: 'projectionRevisionId',
    }),
  },
});

export const ProjectionSourceRevision = entity({
  name: 'ProjectionSourceRevision',
  fields: projectionSourceRevisionFields,
  relations: {
    projectionRevision: relation.belongsTo(ProjectionRevision, {
      via: 'projectionRevisionId',
    }),
    sourceRevision: relation.belongsTo(AtlasSourceRevision, { via: 'sourceRevisionId' }),
  },
});

export const ProjectionReconciliationLock = entity({
  name: 'ProjectionReconciliationLock',
  fields: projectionReconciliationLockFields,
});

export const WebhookDelivery = entity({
  name: 'WebhookDelivery',
  fields: webhookDeliveryFields,
  relations: {
    projectionRevision: relation.belongsTo(ProjectionRevision, {
      via: 'projectionRevisionId',
    }),
  },
});

const resolvePlanTarget = (
  reference: string,
  sourceId: string,
  planByPath: Map<string, ParsedPlan>,
) => {
  const cleanReference = reference.trim().replace(/^`|`$/g, '');
  const sourceRelativePlan = cleanReference.startsWith('plans/')
    ? `${sourceId}://plans/${path.posix.basename(cleanReference, '.md')}`
    : !cleanReference.includes('://') && /^\d+[a-z]?(?:-|$)/i.test(cleanReference)
      ? `${sourceId}://plans/${cleanReference.replace(/\.md$/, '')}`
      : null;
  const planBySourceKey = [...planByPath.values()].find(
    plan => plan.sourceId === sourceId && plan.key.toLowerCase() === cleanReference.toLowerCase(),
  );

  return planByPath.get(cleanReference) ??
    (sourceRelativePlan ? planByPath.get(sourceRelativePlan) : undefined) ??
    planBySourceKey;
};

const resolveItemTarget = (
  reference: string,
  itemByReference: Map<string, ParsedAtlasItem>,
) => itemByReference.get(reference.trim().replace(/^`|`$/g, ''));

const resolvePullRequestEvidence = (
  source: ParsedAtlasSource,
  observedPullRequests: AtlasObservedPullRequest[],
) => {
  const planByPath = new Map(source.plans.map(plan => [plan.path, plan]));
  const itemByReference = new Map(
    source.items.flatMap(item => [
      [item.id, item] as const,
      [item.path, item] as const,
    ]),
  );
  const bindings = [
    ...new Map(
      observedPullRequests
        .flatMap(pullRequest =>
          pullRequest.directives.flatMap(directive => {
            const plan = resolvePlanTarget(directive.target, pullRequest.sourceId, planByPath);
            const item = resolveItemTarget(directive.target, itemByReference);
            const target = plan
              ? { nodeId: plan.id, kind: 'plan' as const }
              : item
                ? { nodeId: item.nodeId, kind: 'item' as const }
                : null;

            if (!target) {
              return [];
            }

            const id = `${pullRequest.id}->${target.nodeId}:${directive.kind}`;

            return [
              {
                id,
                pullRequestId: pullRequest.id,
                itemId: target.kind === 'item' ? target.nodeId : null,
                planId: target.kind === 'plan' ? target.nodeId : null,
                targetNodeId: target.nodeId,
                targetKind: target.kind,
                kind: directive.kind,
                provenance: 'explicit' as const,
              },
            ];
          }),
        )
        .map(binding => [binding.id, binding] as const),
    ).values(),
  ];
  const linkedPullRequestIds = new Set(bindings.map(binding => binding.pullRequestId));

  return {
    bindings,
    pullRequests: observedPullRequests.filter(pullRequest =>
      linkedPullRequestIds.has(pullRequest.id),
    ),
  };
};

type ResolvedPullRequestEvidence = ReturnType<typeof resolvePullRequestEvidence>;

export const ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID = 'atlas:pull-request-evidence';
const pullRequestEvidenceMaterializerVersion = '1';

export type AtlasPullRequestEvidenceCheckpoint = ReplicatedVersionedModelSnapshot<{
  bindings: ResolvedPullRequestEvidence['bindings'];
  signatures: [string, string][];
  targets: string;
  uniquePullRequests: boolean;
}>;

export const createAtlasPullRequestEvidenceMaterializer = (
  initial?: AtlasPullRequestEvidenceCheckpoint,
) => {
  let checkpoint =
    initial?.acceptance.derivationId === ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID &&
    initial.acceptance.materializerVersion === pullRequestEvidenceMaterializerVersion
      ? initial
      : undefined;

  return async (
    source: ParsedAtlasSource,
    pullRequests: AtlasObservedPullRequest[],
    acceptedCollections: readonly AtlasAcceptedPullRequestEvidence[],
  ) => {
    // GitHub can revise a record at the inclusive timestamp boundary.
    const pullRequestInput = {
      collections: acceptedCollections.map(({ sourceId, snapshot }) => [sourceId, snapshot.frontier]),
      pullRequests,
    };
    const dependencies = readReplicatedEntityDependencies(
      EvidenceBinding,
      new Map<string, unknown>([
        [PullRequest.name, pullRequestInput],
        [AtlasItem.name, source.items.map(({ id, path, nodeId }) => [id, path, nodeId])],
        [AtlasPlan.name, source.plans.map(({ id, path, sourceId, key }) => [id, path, sourceId, key])],
      ]),
    );
    const targets = createHash('sha256')
      .update(JSON.stringify(dependencies.filter(([name]) => name !== PullRequest.name)))
      .digest('hex');
    const frontier = createHash('sha256').update(JSON.stringify(dependencies)).digest('hex');
    const previous = checkpoint;

    if (previous?.acceptance.sourceFrontier === frontier) {
      const linkedIds = new Set(previous.state.bindings.map(binding => binding.pullRequestId));
      return {
        evidence: {
          bindings: previous.state.bindings,
          pullRequests: pullRequests.filter(({ id }) => linkedIds.has(id)),
        },
        checkpoint: previous,
        mode: 'reused' as const,
        derivedPullRequestCount: 0,
      };
    }

    const signatures = new Map(
      pullRequests.map(({ id, sourceId, directives }) => [id, JSON.stringify([sourceId, directives])]),
    );
    const uniquePullRequests = signatures.size === pullRequests.length;
    const incremental =
      previous?.state.targets === targets && previous.state.uniquePullRequests && uniquePullRequests
        ? previous
        : undefined;
    const previousSignatures = new Map(incremental?.state.signatures);
    const changedPullRequests = incremental
      ? pullRequests.filter(({ id }) => previousSignatures.get(id) !== signatures.get(id))
      : pullRequests;

    const runner = createReplicatedVersionedMaterializerRunner<
      { source: ParsedAtlasSource; pullRequests: AtlasObservedPullRequest[] },
      string[],
      ResolvedPullRequestEvidence
    >(
      {
        id: ATLAS_PULL_REQUEST_EVIDENCE_MATERIALIZER_ID,
        version: pullRequestEvidenceMaterializerVersion,
        affectedBy: outputs => ({ status: 'known', outputs }),
        derive: async (input, context) => {
          const affected = new Set(context.affectedOutputs ?? []);
          const state = resolvePullRequestEvidence(
            input.source,
            context.mode === 'incremental'
              ? input.pullRequests.filter(({ id }) => affected.has(id))
              : input.pullRequests,
          );
          if (context.mode === 'incremental') {
            const unchangedBindings = (context.previous?.state.bindings ?? []).filter(
              binding => !affected.has(binding.pullRequestId),
            );
            const bindingsByPullRequest = Map.groupBy(
              [...unchangedBindings, ...state.bindings],
              binding => binding.pullRequestId,
            );
            state.bindings = input.pullRequests.flatMap(
              ({ id }) => bindingsByPullRequest.get(id) ?? [],
            );
            state.pullRequests = input.pullRequests.filter(({ id }) => bindingsByPullRequest.has(id));
          }
          return {
            acceptedFrontier: context.sourceFrontier,
            state,
            artifacts: [],
            changes: [],
            dependencies: [],
            diagnostics: [],
          };
        },
      },
      incremental
        ? {
            initial: {
              snapshot: {
                acceptance: incremental.acceptance,
                state: { bindings: incremental.state.bindings, pullRequests: [] },
              },
              dependencies: [],
            },
          }
        : {},
    );
    const input = { source, pullRequests };
    const { result } = await runner.run(
      incremental
        ? {
            mode: 'incremental',
            input,
            delta: [
              ...changedPullRequests.map(({ id }) => id),
              ...[...previousSignatures.keys()].filter(id => !signatures.has(id)),
            ],
            baseSourceFrontier: incremental.acceptance.sourceFrontier,
            sourceFrontier: frontier,
          }
        : { mode: 'rebuild', input, sourceFrontier: frontier },
    );
    if (result.status !== 'accepted') {
      throw new Error(`Atlas pull request evidence materialization failed: ${result.reason}.`);
    }

    checkpoint = {
      acceptance: result.snapshot.acceptance,
      state: {
        bindings: result.snapshot.state.bindings,
        signatures: [...signatures],
        targets,
        uniquePullRequests,
      },
    };
    return {
      evidence: result.snapshot.state,
      checkpoint,
      mode: incremental ? 'incremental' as const : 'rebuilt' as const,
      derivedPullRequestCount: changedPullRequests.length,
    };
  };
};

const resolveReleaseEvidence = (
  source: ParsedAtlasSource,
  observedReleases: AtlasObservedRelease[],
  observedPullRequests: AtlasObservedPullRequest[],
  resolvedPullRequestEvidence: ReturnType<typeof resolvePullRequestEvidence>,
) => {
  const planByPath = new Map(source.plans.map(plan => [plan.path, plan]));
  const itemByReference = new Map(
    source.items.flatMap(item => [
      [item.id, item] as const,
      [item.path, item] as const,
    ]),
  );

  return observedReleases.flatMap(release => {
    const componentVersions = release.componentVersions.map(componentVersion => {
      const explicitBindings = componentVersion.directives.flatMap(directive => {
        const plan = resolvePlanTarget(directive.target, release.sourceId, planByPath);
        const item = resolveItemTarget(directive.target, itemByReference);
        const targetNodeId = plan?.id ?? item?.nodeId;

        return targetNodeId
          ? [
              {
                kind: directive.kind,
                provenance: 'explicit-release-note' as const,
                targetNodeId,
              },
            ]
          : [];
      });
      const includedPullRequests = observedPullRequests.filter(
        pullRequest =>
          pullRequest.mergeCommitSha &&
          componentVersion.commitShas.some(commitSha =>
            pullRequest.mergeCommitSha?.toLowerCase().startsWith(commitSha),
          ),
      );
      const includedPullRequestIds = new Set(
        includedPullRequests.map(pullRequest => pullRequest.id),
      );
      const pullRequestById = new Map(
        includedPullRequests.map(pullRequest => [pullRequest.id, pullRequest] as const),
      );
      const includedBindings = resolvedPullRequestEvidence.bindings.flatMap(binding => {
        const pullRequest = pullRequestById.get(binding.pullRequestId);

        return includedPullRequestIds.has(binding.pullRequestId) && pullRequest
          ? [
              {
                kind: binding.kind,
                provenance: 'included-pull-request' as const,
                pullRequest: {
                  number: pullRequest.number,
                  url: pullRequest.url,
                },
                targetNodeId: binding.targetNodeId,
              },
            ]
          : [];
      });
      const bindings = [
        ...new Map(
          [...explicitBindings, ...includedBindings].map(binding => [
            `${binding.provenance}:${binding.kind}:${binding.targetNodeId}`,
            binding,
          ]),
        ).values(),
      ];

      return {
        id: componentVersion.id,
        packageName: componentVersion.packageName,
        version: componentVersion.version,
        notes: componentVersion.notes,
        bindings,
      };
    });

    return componentVersions.some(componentVersion => componentVersion.bindings.length > 0)
      ? [
          {
            componentVersions,
            id: release.id,
            name: release.name,
            prerelease: release.prerelease,
            publishedAt: release.publishedAt,
            repositoryFullName: release.repositoryFullName,
            tagName: release.tagName,
            url: release.url,
          },
        ]
      : [];
  });
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const sourceIdForRecord = (record: NormalizedAtlasSourceRecord) =>
  record.sourceId ?? 'atlas';

const buildInMemorySourceRevisions = (records: NormalizedAtlasSourceRecord[]) => {
  const recordsBySource = new Map<string, NormalizedAtlasSourceRecord[]>();

  for (const record of records) {
    const sourceId = sourceIdForRecord(record);
    recordsBySource.set(sourceId, [...(recordsBySource.get(sourceId) ?? []), record]);
  }

  return [...recordsBySource].map(([sourceId, sourceRecords]) => {
    const revision = sha256(
      sourceRecords
        .sort((left, right) => left.canonicalPath.localeCompare(right.canonicalPath))
        .map(record => `${record.canonicalPath}\0${record.content}`)
        .join('\0'),
    );

    return {
      id: `${sourceId}:markdown:${revision}`,
      sourceId,
      repository: null,
      authority: 'markdown' as const,
      revision,
      revisionKind: 'content-sha256' as const,
      observedAt: '1970-01-01T00:00:00.000Z',
    };
  });
};

const sourceRecordKind = (record: NormalizedAtlasSourceRecord) =>
  isAtlasItemMarkdownPath(record.sourcePath) || isAtlasPackageManifestPath(record.sourcePath)
    ? ('item' as const)
    : record.sourcePath.startsWith('plans/')
      ? ('plan' as const)
      : ('other' as const);

export const buildAtlasOntahiDatasetFromSource = (
  { items, plans }: ParsedAtlasSource,
  records: NormalizedAtlasSourceRecord[],
  observedPullRequests: AtlasObservedPullRequest[] = [],
  loadedSourceRevisions?: AtlasLoadedSourceRevision[],
  observedReleases: AtlasObservedRelease[] = [],
  measure: <T>(stage: string, run: () => T) => T = (_stage, run) => run(),
  materializedEvidence?: ResolvedPullRequestEvidence,
) => {
  const planByPath = new Map(plans.map(plan => [plan.path, plan]));
  const itemBySemanticId = new Map(items.map(item => [item.id, item]));
  const resolvedEvidence =
    materializedEvidence ??
    measure('resolve-pull-request-evidence', () =>
      resolvePullRequestEvidence({ items, plans }, observedPullRequests),
    );
  const releases = measure('resolve-release-evidence', () =>
    resolveReleaseEvidence({ items, plans }, observedReleases, observedPullRequests, resolvedEvidence),
  );
  const sourceRevisions = loadedSourceRevisions ?? buildInMemorySourceRevisions(records);
  const sourceRevisionBySourceId = new Map(
    sourceRevisions.map(revision => [revision.sourceId, revision]),
  );
  const sourceRecords = records.map(record => {
    const sourceId = sourceIdForRecord(record);
    const sourceRevision = sourceRevisionBySourceId.get(sourceId);

    if (!sourceRevision) {
      throw new Error(`Atlas source ${sourceId} has no observed revision.`);
    }

    return {
      id: `source-record:${sourceId}:${record.sourcePath}`,
      canonicalPath: record.canonicalPath,
      sourceId,
      sourceRevisionId: sourceRevision.id,
      sourcePath: record.sourcePath,
      sourceFilePath: record.sourceFilePath ?? null,
      recordKind: sourceRecordKind(record),
      content: record.content,
      contentHash: sha256(record.content),
    };
  });
  const sourceRecordBySourcePath = new Map(
    sourceRecords.map(record => [`${record.sourceId}\0${record.sourcePath}`, record]),
  );
  const sourceMetadataFor = (sourcePath: string, sourceId: string | undefined) => {
    const normalizedSourceId = sourceId ?? 'atlas';
    const sourceRevision = sourceRevisionBySourceId.get(normalizedSourceId);
    const sourceRecord = sourceRecordBySourcePath.get(
      `${normalizedSourceId}\0${sourcePath}`,
    );

    if (!sourceRevision || !sourceRecord) {
      throw new Error(`Atlas record ${sourcePath} has incomplete source provenance.`);
    }

    return {
      sourceId: normalizedSourceId,
      sourceRevisionId: sourceRevision.id,
      sourceRecordId: sourceRecord.id,
    };
  };
  const snapshot = measure('build-projection-snapshot', () =>
    buildPlanWorkstreamSnapshotFromParsedSource({ items, plans }, measure),
  );
  const sourceRevisionSetHash = sha256(
    sourceRevisions
      .map(revision => revision.id)
      .sort((left, right) => left.localeCompare(right))
      .join('\0'),
  );
  const projectionRevisionId = `projection:in-memory:${sourceRevisionSetHash}`;
  const workspaceSources = sourceRevisions.map(revision => ({
    id: `workspace-source:${revision.sourceId}`,
    workspaceId: '00000000-0000-4000-8000-000000000137',
    sourceId: revision.sourceId,
    provider: revision.repository ? ('github' as const) : ('local' as const),
    providerInstallationId: null,
    repository: revision.repository ?? null,
    ref: revision.revisionKind === 'git' ? revision.revision : 'main',
    status: 'active' as const,
    contributorAccess: 'approval-required' as const,
    createdAt: revision.observedAt,
    updatedAt: revision.observedAt,
  }));

  const dataset = {
    AtlasUser: [],
    AtlasAuthAccount: [],
    AtlasExecutionStream: [],
    AtlasExecutionStreamActivity: [],
    AtlasExecutionStreamRoot: [],
    AtlasWorkspaceSource: workspaceSources,
    AtlasWorkspaceContributor: deriveWorkspaceContributors({
      sources: workspaceSources,
      pullRequests: observedPullRequests,
    }),
    AtlasWorkspaceSourceImport: [],
    AtlasWorkspaceProjectionRevision: [],
    AtlasWorkspaceModelConnection: [],
    AtlasSourceRevision: sourceRevisions,
    AtlasSourceRecord: sourceRecords,
    AtlasItem: items.map(item => ({
      id: item.nodeId,
      semanticId: item.id,
      title: item.title,
      kind: item.kind,
      status: item.status,
      parentId: item.parent ? `atlas:${item.parent}` : null,
      ...sourceMetadataFor(item.sourcePath, item.sourceId),
    })),
    AtlasPlan: plans.map(plan => ({
      id: plan.id,
      path: plan.path,
      title: plan.title,
      status: plan.status,
      parentPlanId: plan.parentPlanPath
        ? (planByPath.get(plan.parentPlanPath)?.id ?? null)
        : null,
      ...sourceMetadataFor(plan.sourcePath, plan.sourceId),
    })),
    AtlasShapingBinding: items.flatMap(item =>
      item.relatedPlans.flatMap(planPath => {
        const plan = planByPath.get(planPath);

        return plan
          ? [
              {
                id: `${item.nodeId}->${plan.id}:shaped-by`,
                itemId: item.nodeId,
                planId: plan.id,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasSupportBinding: items.flatMap(item =>
      item.supports.flatMap(targetSemanticId => {
        const target = itemBySemanticId.get(targetSemanticId);

        return target && target.id !== item.id
          ? [
              {
                id: `${item.nodeId}->${target.nodeId}:supports`,
                sourceItemId: item.nodeId,
                targetItemId: target.nodeId,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasTypeBinding: items.flatMap(item =>
      item.typeOf.flatMap(targetSemanticId => {
        const target = itemBySemanticId.get(targetSemanticId);

        return target && target.id !== item.id
          ? [
              {
                id: `${item.nodeId}->${target.nodeId}:type-of`,
                sourceItemId: item.nodeId,
                targetItemId: target.nodeId,
                ...sourceMetadataFor(item.sourcePath, item.sourceId),
              },
            ]
          : [];
      }),
    ),
    AtlasPlanRelationBinding: plans.flatMap(plan =>
      plan.relatedLinks.flatMap(link => {
        const target = planByPath.get(link.path);

        return target && target.id !== plan.id
          ? [
              {
                id: `${plan.id}->${target.id}:${link.kind}`,
                sourcePlanId: plan.id,
                targetPlanId: target.id,
                kind: link.kind,
                ...sourceMetadataFor(plan.sourcePath, plan.sourceId),
              },
            ]
          : [];
      }),
    ),
    PullRequest: PullRequest.replicated.source(resolvedEvidence.pullRequests),
    EvidenceBinding: EvidenceBinding.replicated.derive(resolvedEvidence),
    ProjectionRevision: [
      {
        id: projectionRevisionId,
        trigger: 'bootstrap',
        sourceRevisionSetHash,
        snapshotJson: JSON.stringify(snapshot),
        diagnosticsJson: '{}',
        startedAt: '1970-01-01T00:00:00.000Z',
        completedAt: '1970-01-01T00:00:00.000Z',
        status: 'completed' as const,
      },
    ],
    ProjectionSourceRevision: sourceRevisions.map(revision => ({
      id: `${projectionRevisionId}:${revision.id}`,
      projectionRevisionId,
      sourceRevisionId: revision.id,
      sourceId: revision.sourceId,
    })),
    ProjectionReconciliationLock: [],
    WebhookDelivery: [],
  };
  const pullRequestById = new Map(
    dataset.PullRequest.map(pullRequest => [pullRequest.id, pullRequest] as const),
  );
  const evidence = dataset.EvidenceBinding.flatMap(binding => {
    const pullRequest = pullRequestById.get(binding.pullRequestId);

    return pullRequest
      ? [
          {
            id: binding.id,
            kind: binding.kind,
            provenance: binding.provenance,
            targetNodeId: binding.targetNodeId,
            pullRequest: {
              authorAvatarUrl: pullRequest.authorAvatarUrl,
              authorLogin: pullRequest.authorLogin,
              mergeCommitSha: pullRequest.mergeCommitSha,
              mergedByAvatarUrl: pullRequest.mergedByAvatarUrl,
              mergedByLogin: pullRequest.mergedByLogin,
              mergedAt: pullRequest.mergedAt,
              number: pullRequest.number,
              repositoryFullName: pullRequest.repositoryFullName,
              title: pullRequest.title,
              url: pullRequest.url,
            },
          },
        ]
      : [];
  });
  dataset.ProjectionRevision[0]!.snapshotJson = measure('serialize-projection-snapshot', () => JSON.stringify({
    ...snapshot,
    edges: projectAtlasTopology({
      items: dataset.AtlasItem,
      plans: dataset.AtlasPlan,
      shapingBindings: dataset.AtlasShapingBinding,
      supportBindings: dataset.AtlasSupportBinding,
      typeBindings: dataset.AtlasTypeBinding,
      planRelationBindings: dataset.AtlasPlanRelationBinding,
    }),
    evidence,
    releases,
  }));

  return dataset;
};

export const buildAtlasOntahiDataset = (
  records: NormalizedAtlasSourceRecord[],
  observedPullRequests: AtlasObservedPullRequest[] = [],
  loadedSourceRevisions?: AtlasLoadedSourceRevision[],
  observedReleases: AtlasObservedRelease[] = [],
) =>
  buildAtlasOntahiDatasetFromSource(
    parseAtlasSourceRecords(records),
    records,
    observedPullRequests,
    loadedSourceRevisions,
    observedReleases,
  );

const atlasItemContextQuery = (semanticId: string) =>
  query(AtlasItem)
    .where(item => item.semanticId.eq(semanticId))
    .select(item => ({
      id: item.id,
      semanticId: item.semanticId,
      title: item.title,
      kind: item.kind,
      status: item.status,
      parent: item.parent.select(parent => ({
        id: parent.id,
        semanticId: parent.semanticId,
        title: parent.title,
      })),
      children: item.children
        .select(child => ({
          id: child.id,
          semanticId: child.semanticId,
          title: child.title,
        }))
        .orderBy(child => child.title),
      shapingBindings: item.shapingBindings
        .select(binding => ({
          plan: binding.plan.select(plan => ({
            id: plan.id,
            path: plan.path,
            title: plan.title,
            status: plan.status,
          })),
        }))
        .orderBy(binding => binding.id),
    }))
    .first();

export type AtlasItemContext = {
  id: string;
  semanticId: string;
  title: string;
  kind: string;
  status: string;
  parent: { id: string; semanticId: string; title: string } | null;
  children: Array<{ id: string; semanticId: string; title: string }>;
  shapingBindings: Array<{
    plan: { id: string; path: string; title: string; status: string } | null;
  }>;
};

export type AtlasTopologyEdge = {
  id: string;
  from: string;
  to: string;
  kind: 'contains' | 'follow-up' | 'related' | 'shaped-by' | 'supports' | 'type-of';
};

type AtlasTopologyRows = {
  items: Array<{ id: string; parentId: string | null }>;
  plans: Array<{ id: string; parentPlanId: string | null }>;
  shapingBindings: Array<{ id: string; itemId: string; planId: string }>;
  supportBindings: Array<{
    id: string;
    sourceItemId: string;
    targetItemId: string;
  }>;
  typeBindings: Array<{
    id: string;
    sourceItemId: string;
    targetItemId: string;
  }>;
  planRelationBindings: Array<{
    id: string;
    sourcePlanId: string;
    targetPlanId: string;
    kind: 'follow-up' | 'related';
  }>;
};

const rootNodeId = 'root:planning';

const hasContainmentPath = (
  descendantId: string,
  ancestorId: string,
  parentByItemId: Map<string, string | null>,
) => {
  const visited = new Set<string>();
  let currentId: string | null = descendantId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const parentId: string | null = parentByItemId.get(currentId) ?? null;

    if (parentId === ancestorId) {
      return true;
    }

    currentId = parentId;
  }

  return false;
};

export const projectAtlasTopology = ({
  items,
  plans,
  shapingBindings,
  supportBindings,
  typeBindings,
  planRelationBindings,
}: AtlasTopologyRows): AtlasTopologyEdge[] => {
  const itemIds = new Set(items.map(item => item.id));
  const parentByItemId = new Map(
    items.map(item => [item.id, item.parentId && itemIds.has(item.parentId) ? item.parentId : null]),
  );
  const referencedPlanIds = new Set(shapingBindings.map(binding => binding.planId));
  const visiblePlanIds = new Set(
    plans.filter(plan => referencedPlanIds.has(plan.id)).map(plan => plan.id),
  );
  const edges: AtlasTopologyEdge[] = [];
  const edgeIds = new Set<string>();
  const addEdge = (edge: AtlasTopologyEdge) => {
    if (!edgeIds.has(edge.id)) {
      edgeIds.add(edge.id);
      edges.push(edge);
    }
  };

  for (const item of items) {
    const parentId = parentByItemId.get(item.id) ?? null;
    addEdge({
      id: `${parentId ?? rootNodeId}->${item.id}:contains`,
      from: parentId ?? rootNodeId,
      to: item.id,
      kind: 'contains',
    });
  }

  for (const binding of shapingBindings) {
    const hiddenByDescendant = shapingBindings.some(
      candidate =>
        candidate.id !== binding.id &&
        candidate.planId === binding.planId &&
        hasContainmentPath(candidate.itemId, binding.itemId, parentByItemId),
    );

    if (!hiddenByDescendant && itemIds.has(binding.itemId) && visiblePlanIds.has(binding.planId)) {
      addEdge({
        id: binding.id,
        from: binding.itemId,
        to: binding.planId,
        kind: 'shaped-by',
      });
    }
  }

  for (const binding of supportBindings) {
    const isRedundant =
      hasContainmentPath(binding.sourceItemId, binding.targetItemId, parentByItemId) ||
      hasContainmentPath(binding.targetItemId, binding.sourceItemId, parentByItemId);

    if (
      !isRedundant &&
      itemIds.has(binding.sourceItemId) &&
      itemIds.has(binding.targetItemId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourceItemId,
        to: binding.targetItemId,
        kind: 'supports',
      });
    }
  }

  for (const binding of typeBindings) {
    if (
      binding.sourceItemId !== binding.targetItemId &&
      itemIds.has(binding.sourceItemId) &&
      itemIds.has(binding.targetItemId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourceItemId,
        to: binding.targetItemId,
        kind: 'type-of',
      });
    }
  }

  for (const plan of plans) {
    if (
      visiblePlanIds.has(plan.id) &&
      plan.parentPlanId &&
      visiblePlanIds.has(plan.parentPlanId)
    ) {
      addEdge({
        id: `${plan.parentPlanId}->${plan.id}:contains`,
        from: plan.parentPlanId,
        to: plan.id,
        kind: 'contains',
      });
    }
  }

  for (const binding of planRelationBindings) {
    if (
      visiblePlanIds.has(binding.sourcePlanId) &&
      visiblePlanIds.has(binding.targetPlanId)
    ) {
      addEdge({
        id: binding.id,
        from: binding.sourcePlanId,
        to: binding.targetPlanId,
        kind: binding.kind,
      });
    }
  }

  return edges;
};

const atlasItemsTopologyQuery = query(AtlasItem).select(item => ({
  id: item.id,
  parentId: item.parentId,
}));

const atlasItemIndexQuery = query(AtlasItem)
  .select(item => ({ semanticId: item.semanticId }))
  .orderBy(item => item.semanticId);

const atlasPlansTopologyQuery = query(AtlasPlan).select(plan => ({
  id: plan.id,
  parentPlanId: plan.parentPlanId,
}));

const atlasShapingTopologyQuery = query(AtlasShapingBinding).select(binding => ({
  id: binding.id,
  itemId: binding.itemId,
  planId: binding.planId,
}));

const atlasSupportTopologyQuery = query(AtlasSupportBinding).select(binding => ({
  id: binding.id,
  sourceItemId: binding.sourceItemId,
  targetItemId: binding.targetItemId,
}));

const atlasTypeTopologyQuery = query(AtlasTypeBinding).select(binding => ({
  id: binding.id,
  sourceItemId: binding.sourceItemId,
  targetItemId: binding.targetItemId,
}));

const atlasPlanRelationsTopologyQuery = query(AtlasPlanRelationBinding).select(binding => ({
  id: binding.id,
  sourcePlanId: binding.sourcePlanId,
  targetPlanId: binding.targetPlanId,
  kind: binding.kind,
}));

const atlasEvidenceQuery = query(EvidenceBinding)
  .select(binding => ({
    id: binding.id,
    kind: binding.kind,
    provenance: binding.provenance,
    targetNodeId: binding.targetNodeId,
    pullRequest: binding.pullRequest.select(pullRequest => ({
      authorAvatarUrl: pullRequest.authorAvatarUrl,
      authorLogin: pullRequest.authorLogin,
      mergeCommitSha: pullRequest.mergeCommitSha,
      mergedByAvatarUrl: pullRequest.mergedByAvatarUrl,
      mergedByLogin: pullRequest.mergedByLogin,
      mergedAt: pullRequest.mergedAt,
      number: pullRequest.number,
      repositoryFullName: pullRequest.repositoryFullName,
      title: pullRequest.title,
      url: pullRequest.url,
    })),
  }))
  .orderBy(binding => binding.id);

const latestProjectionRevisionQuery = query(ProjectionRevision)
  .select(revision => ({
    id: revision.id,
    snapshotJson: revision.snapshotJson,
  }))
  .orderBy(revision => revision.startedAt.desc())
  .first();

const latestWorkspaceProjectionRevisionQuery = (workspaceId: string) =>
  query(AtlasWorkspaceProjectionRevision)
    .where(revision => revision.workspaceId.eq(workspaceId))
    .select(revision => ({ snapshotJson: revision.snapshotJson }))
    .orderBy(revision => revision.startedAt.desc())
    .first();

const atlasSourceRecordsQuery = query(AtlasSourceRecord)
  .select(record => ({
    canonicalPath: record.canonicalPath,
    content: record.content,
    sourceFilePath: record.sourceFilePath,
    sourceId: record.sourceId,
    sourcePath: record.sourcePath,
  }))
  .orderBy(record => record.canonicalPath);

const atlasUserIdentityQuery = (id: string) =>
  query(AtlasUser)
    .where(user => user.id.eq(id))
    .select(user => ({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      accounts: user.accounts
        .select(account => ({
          id: account.id,
          issuer: account.issuer,
          accountId: account.accountId,
          providerId: account.providerId,
        }))
        .orderBy(account => account.providerId),
    }))
    .first();

const atlasExecutionStreamsBaseQuery = (userId: string) =>
  query(AtlasExecutionStream)
    .where(stream => stream.userId.eq(userId))
    .select(stream => ({
      id: stream.id,
      mode: stream.mode,
      status: stream.status,
      title: stream.title,
      openedAt: stream.openedAt,
      closedAt: stream.closedAt,
      archivedAt: stream.archivedAt,
      lastActivityAt: stream.lastActivityAt,
      updatedAt: stream.updatedAt,
      currentFocusPlanId: stream.currentFocusPlanId,
      forkedFromStream: stream.forkedFrom.select(source => ({
        id: source.id,
        title: source.title,
      })),
    }));

const atlasExecutionStreamsQuery = (
  userId: string,
  status: 'closed' | 'open',
) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => stream.status.eq(status))
    .where(stream => stream.archivedAt.isNull())
    .orderBy(stream => stream.openedAt.desc());

const atlasExecutionStreamByIdQuery = (userId: string, streamId: string) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => stream.id.eq(streamId))
    .first();

const atlasArchivedExecutionStreamsQuery = (userId: string) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => selectionNot(stream.archivedAt.isNull()))
    .orderBy(stream => stream.archivedAt.desc());

const atlasExecutionStreamRootsQuery = (streamIds: string[]) =>
  query(AtlasExecutionStreamRoot)
    .where(root => root.streamId.in(streamIds))
    .select(root => ({
      id: root.id,
      streamId: root.streamId,
      planId: root.planId,
      addedAt: root.addedAt,
    }))
    .orderBy(root => root.addedAt);

const atlasExecutionStreamActivitiesQuery = (streamIds: string[]) =>
  query(AtlasExecutionStreamActivity)
    .where(activity => activity.streamId.in(streamIds))
    .select(activity => ({
      id: activity.id,
      streamId: activity.streamId,
      pullRequestId: activity.pullRequestId,
      planId: activity.planId,
      attribution: activity.attribution,
      kind: activity.kind,
      occurredAt: activity.occurredAt,
    }))
    .orderBy(activity => activity.occurredAt.desc())
    .limit(50);

const atlasExecutionStreamPlansQuery = (planIds: string[]) =>
  query(AtlasPlan)
    .where(plan => plan.id.in(planIds))
    .select(plan => ({
      id: plan.id,
      path: plan.path,
      status: plan.status,
      title: plan.title,
    }));

const atlasExecutionStreamPullRequestsQuery = (pullRequestIds: string[]) =>
  query(PullRequest)
    .where(pullRequest => pullRequest.id.in(pullRequestIds))
    .select(pullRequest => ({
      id: pullRequest.id,
      authorLogin: pullRequest.authorLogin,
      mergedAt: pullRequest.mergedAt,
      number: pullRequest.number,
      repositoryFullName: pullRequest.repositoryFullName,
      title: pullRequest.title,
      url: pullRequest.url,
    }));

const serializeAtlasTimestamp = (value: unknown) =>
  value instanceof Date ? value.toISOString() : String(value);

export type AtlasEvidenceProjection = {
  id: string;
  kind: 'implements' | 'shapes';
  provenance: 'explicit';
  targetNodeId: string;
  pullRequest: {
    authorAvatarUrl: string | null;
    authorLogin: string | null;
    mergeCommitSha: string | null;
    mergedByAvatarUrl: string | null;
    mergedByLogin: string | null;
    mergedAt: string;
    number: number;
    repositoryFullName: string;
    title: string;
    url: string;
  };
};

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
  AtlasExecutionStream,
  AtlasExecutionStreamActivity,
  AtlasExecutionStreamRoot,
  AtlasSourceRevision,
  AtlasSourceRecord,
  AtlasSourceChangeSet,
  AtlasSourceChangeSetApplication,
  AtlasItem,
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
    getWorkspaceSourceTaskRun: (ref: { taskId: string; runId: string }) =>
      Effect.runPromise(input.taskStorage.getSnapshot(ref)),
    listWorkspaceSources: (workspaceId: string) =>
      application.graph.read(
        query(application.graph.entities.AtlasWorkspaceSource)
          .where(source => source.workspaceId.eq(workspaceId))
          .where(source => source.status.eq('active'))
          .select(source => ({
            id: source.id,
            ref: source.ref,
            repository: source.repository,
            sourceId: source.sourceId,
            status: source.status,
          })),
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
        ...(options.assistantProvider ? { assistant: {
          provider: options.assistantProvider,
          authorize: (_userId, workspaceId) =>
            Effect.succeed(
              workspaceId === '00000000-0000-4000-8000-000000000137',
            ),
          retrievePlans: question =>
            Effect.sync(() => {
              const recordsById = new Map(
                dataset.AtlasSourceRecord.map(record => [record.id, record]),
              );
              return retrieveRelevantPlanDocuments(
                question,
                dataset.AtlasPlan.flatMap(plan => {
                  const record = recordsById.get(plan.sourceRecordId);
                  return record
                    ? [{
                        id: plan.id,
                        path: plan.path,
                        title: plan.title,
                        status: plan.status,
                        markdown: record.content,
                      }]
                    : [];
                }),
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
