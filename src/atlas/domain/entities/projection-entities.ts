import { field, graphSchema } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

import type { AtlasCapabilities } from './contracts';

import { AtlasSourceChangeSet, AtlasSourceRevision } from './source-entities';

const sourceChangeSetApplicationFields = {
  id: field.id(),
  changeSetId: field.id(),
  projectionRevisionId: field.id(),
  status: field.enum(['applied', 'duplicate']),
  appliedAt: field.nonEmptyString({ trim: true }),
  diagnosticsJson: field.string(),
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
