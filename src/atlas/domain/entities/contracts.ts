import type { Effect } from 'effect';

import type { AtlasWorkspaceCapabilities } from '../../workspace/workspace-entities';

import type { AtlasPlanLinkProposal } from '../plan-link-proposal';



export type AtlasCapabilities = {
  runtime: {
    assistant?: NonNullable<AtlasWorkspaceCapabilities['runtime']['assistant']>;
    agent?: NonNullable<AtlasWorkspaceCapabilities['runtime']['agent']>;
    workspaceAdministration?: AtlasWorkspaceCapabilities['runtime']['workspaceAdministration'];
    workspaceAuthorization: AtlasWorkspaceCapabilities['runtime']['workspaceAuthorization'];
    workspaceProjection?: AtlasWorkspaceCapabilities['runtime']['workspaceProjection'];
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
  authorAvatarUrl?: string;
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
