import { field, graphSchema } from '@ontahi/core';
import { entity, event, relation } from '@ontahi/core/runtime/server';

import type { AtlasCapabilities } from './contracts';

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

const MergedPullRequestInputSchema = graphSchema.object({
  authorAvatarUrl: field.optional(field.string()),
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

const EvidenceBindingRef = entity.ref('EvidenceBinding');

import type { AtlasObservedPullRequest } from '../../github/pull-request-evidence';
import type { ResolvedPullRequestEvidence } from '../atlas-evidence-resolution';
import { AtlasItem } from './atlas-item';
import { AtlasPlan } from './atlas-plan';
import { AtlasItemRef } from './atlas-item-ref';
import { AtlasExecutionStreamActivityRef } from './execution-entity-refs';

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
