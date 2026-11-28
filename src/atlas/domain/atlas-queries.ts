import { query, selectionNot } from '@ontahi/core';

import { AtlasUser, AtlasWorkspaceProjectionRevision, AtlasWorkspaceSource } from '../workspace/workspace-entities';
import {
  AtlasExecutionStream,
  AtlasExecutionStreamActivity,
  AtlasExecutionStreamRoot,
  AtlasItem,
  AtlasPlan,
  AtlasPlanRelationBinding,
  AtlasShapingBinding,
  AtlasSourceRecord,
  AtlasSupportBinding,
  AtlasTypeBinding,
  EvidenceBinding,
  ProjectionRevision,
  PullRequest,
} from './entities';

export const atlasItemContextQuery = (semanticId: string) =>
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

export const atlasItemsTopologyQuery = query(AtlasItem).select(item => ({
  id: item.id,
  parentId: item.parentId,
}));

export const atlasItemIndexQuery = query(AtlasItem)
  .select(item => ({ semanticId: item.semanticId }))
  .orderBy(item => item.semanticId);

export const atlasPlansTopologyQuery = query(AtlasPlan).select(plan => ({
  id: plan.id,
  parentPlanId: plan.parentPlanId,
}));

export const atlasShapingTopologyQuery = query(AtlasShapingBinding).select(binding => ({
  id: binding.id,
  itemId: binding.itemId,
  planId: binding.planId,
}));

export const atlasSupportTopologyQuery = query(AtlasSupportBinding).select(binding => ({
  id: binding.id,
  sourceItemId: binding.sourceItemId,
  targetItemId: binding.targetItemId,
}));

export const atlasTypeTopologyQuery = query(AtlasTypeBinding).select(binding => ({
  id: binding.id,
  sourceItemId: binding.sourceItemId,
  targetItemId: binding.targetItemId,
}));

export const atlasPlanRelationsTopologyQuery = query(AtlasPlanRelationBinding).select(binding => ({
  id: binding.id,
  sourcePlanId: binding.sourcePlanId,
  targetPlanId: binding.targetPlanId,
  kind: binding.kind,
}));

export const atlasEvidenceQuery = query(EvidenceBinding)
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

export const latestProjectionRevisionQuery = query(ProjectionRevision)
  .select(revision => ({
    id: revision.id,
    snapshotJson: revision.snapshotJson,
  }))
  .orderBy(revision => revision.startedAt.desc())
  .first();

export const latestWorkspaceProjectionRevisionQuery = (workspaceId: string) =>
  query(AtlasWorkspaceProjectionRevision)
    .where(revision => revision.workspaceId.eq(workspaceId))
    .select(revision => ({ snapshotJson: revision.snapshotJson }))
    .orderBy(revision => revision.startedAt.desc())
    .first();

export const atlasSourceRecordsQuery = query(AtlasSourceRecord)
  .select(record => ({
    canonicalPath: record.canonicalPath,
    content: record.content,
    sourceFilePath: record.sourceFilePath,
    sourceId: record.sourceId,
    sourcePath: record.sourcePath,
  }))
  .orderBy(record => record.canonicalPath);

export const atlasUserIdentityQuery = (id: string) =>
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

export const atlasExecutionStreamsQuery = (
  userId: string,
  status: 'closed' | 'open',
) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => stream.status.eq(status))
    .where(stream => stream.archivedAt.isNull())
    .orderBy(stream => stream.openedAt.desc());

export const atlasExecutionStreamByIdQuery = (userId: string, streamId: string) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => stream.id.eq(streamId))
    .first();

export const atlasArchivedExecutionStreamsQuery = (userId: string) =>
  atlasExecutionStreamsBaseQuery(userId)
    .where(stream => selectionNot(stream.archivedAt.isNull()))
    .orderBy(stream => stream.archivedAt.desc());

export const atlasExecutionStreamRootsQuery = (streamIds: string[]) =>
  query(AtlasExecutionStreamRoot)
    .where(root => root.streamId.in(streamIds))
    .select(root => ({
      id: root.id,
      streamId: root.streamId,
      planId: root.planId,
      addedAt: root.addedAt,
    }))
    .orderBy(root => root.addedAt);

export const atlasExecutionStreamActivitiesQuery = (streamIds: string[]) =>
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

export const atlasExecutionStreamPlansQuery = (planIds: string[]) =>
  query(AtlasPlan)
    .where(plan => plan.id.in(planIds))
    .select(plan => ({
      id: plan.id,
      path: plan.path,
      status: plan.status,
      title: plan.title,
    }));

export const atlasExecutionStreamPullRequestsQuery = (pullRequestIds: string[]) =>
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

export const atlasWorkspaceSourcesQuery = (workspaceId: string) =>
  query(AtlasWorkspaceSource)
    .where(source => source.workspaceId.eq(workspaceId))
    .where(source => source.status.eq('active'))
    .select(source => ({
      id: source.id,
      ref: source.ref,
      repository: source.repository,
      sourceId: source.sourceId,
      status: source.status,
    }));
